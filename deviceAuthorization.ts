import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
} from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  FieldValue,
  getFirestore,
  type Firestore,
} from 'firebase-admin/firestore';
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const ADMIN_EMAIL = 'empreiteirosaminesoficial@gmail.com';
const DEVICE_COLLECTION = 'deviceAuthorizations';

type DeviceRole = 'admin' | 'client';

interface AuthenticatedDeviceRequest extends Request {
  deviceUser?: {
    uid: string;
    email: string;
    role: DeviceRole;
  };
}

function getFirebaseAdmin() {
  const existing = getApps()[0];
  if (existing) {
    return {
      auth: getAuth(existing),
      db: getFirestore(existing),
    };
  }

  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  const credential = serviceAccountJson
    ? cert(JSON.parse(serviceAccountJson))
    : applicationDefault();

  const app = initializeApp({ credential });

  return {
    auth: getAuth(app),
    db: getFirestore(app),
  };
}

function hashInstallationId(installationId: string): string {
  return createHash('sha256')
    .update(installationId)
    .digest('hex');
}

function createDeviceAuthorizationToken(
  uid: string,
  role: DeviceRole,
  deviceId: string,
) {
  const issuedAt = Date.now();
  const expiresAt =
    role === 'client'
      ? issuedAt + 12 * 60 * 60 * 1000
      : null;

  const privateKeyValue =
    process.env.DEVICE_TOKEN_PRIVATE_KEY ||
    (existsSync('.device-token-private.pem')
      ? readFileSync('.device-token-private.pem', 'utf8')
      : '');

  // A assinatura é opcional porque o cliente valida a autorização diretamente
  // pelo endpoint autenticado /check. A ausência da chave não deve bloquear
  // o registro do aparelho.
  if (!privateKeyValue) {
    return { authorizationToken: null, expiresAt };
  }

  const privateKey = createPrivateKey(
    privateKeyValue.replace(/\\n/g, '\n'),
  );
  const payload = {
    version: 1,
    uid,
    role,
    deviceId,
    issuedAt,
    expiresAt,
  };

  const encodedPayload = Buffer
    .from(JSON.stringify(payload))
    .toString('base64url');

  const signature = sign(
    null,
    Buffer.from(encodedPayload),
    privateKey,
  ).toString('base64url');

  return {
    authorizationToken: `${encodedPayload}.${signature}`,
    expiresAt,
  };
}

async function authenticateDeviceRequest(
  req: AuthenticatedDeviceRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authorization = req.headers.authorization || '';
    const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);

    if (!tokenMatch) {
      res.status(401).json({ message: 'Autenticação Firebase obrigatória.' });
      return;
    }

    const { auth, db } = getFirebaseAdmin();
    const decoded = await auth.verifyIdToken(tokenMatch[1], true);

    if (!decoded.uid || !decoded.email || decoded.email_verified !== true) {
      res.status(403).json({ message: 'Conta Google não verificada.' });
      return;
    }

    const email = decoded.email.toLowerCase();
    let role: DeviceRole;

    if (email === ADMIN_EMAIL) {
      role = 'admin';
    } else {
      const requestSnapshot = await db
        .collection('accessRequests')
        .doc(decoded.uid)
        .get();

      const requestData = requestSnapshot.data();

      if (
        !requestSnapshot.exists ||
        requestData?.status !== 'approved' ||
        String(requestData?.email || '').toLowerCase() !== email
      ) {
        res.status(403).json({ message: 'Perfil de cliente não aprovado.' });
        return;
      }

      role = 'client';
    }

    req.deviceUser = {
      uid: decoded.uid,
      email,
      role,
    };

    next();
  } catch (error) {
    console.error('[Dispositivos] Falha na autenticação:', error);
    res.status(401).json({ message: 'Não foi possível validar a autenticação.' });
  }
}

export function createDeviceAuthorizationRouter() {
  const router = express.Router();

  router.post(
    '/register',
    authenticateDeviceRequest,
    async (req: AuthenticatedDeviceRequest, res: Response) => {
      try {
        const user = req.deviceUser;

        if (!user) {
          res.status(401).json({ message: 'Autenticação obrigatória.' });
          return;
        }

        const installationId = req.body?.installationId;

        if (
          typeof installationId !== 'string' ||
          !/^c[A-Za-z0-9_-]{21}$/.test(installationId)
        ) {
          res.status(400).json({ message: 'Identificador de instalação inválido.' });
          return;
        }

        const { db } = getFirebaseAdmin();
        const deviceLimit = user.role === 'admin' ? 2 : 1;
        const deviceId = hashInstallationId(installationId);

        const devicesCollection = db
          .collection(DEVICE_COLLECTION)
          .doc(user.uid)
          .collection('devices');

        const deviceRef = devicesCollection.doc(deviceId);
        const activeDevicesQuery = devicesCollection.where('status', '==', 'active');

        const result = await db.runTransaction(async (transaction) => {
          const deviceSnapshot = await transaction.get(deviceRef);
          const activeDevicesSnapshot = await transaction.get(activeDevicesQuery);

          const deviceStatus = deviceSnapshot.data()?.status;

          const alreadyActive =
            deviceSnapshot.exists &&
            deviceStatus === 'active';

          if (deviceSnapshot.exists && deviceStatus === 'revoked') {
            return {
              authorized: false,
              revoked: true,
              activeDevices: activeDevicesSnapshot.size,
              deviceLimit,
            };
          }

          if (!alreadyActive && activeDevicesSnapshot.size >= deviceLimit) {
            return {
              authorized: false,
              revoked: false,
              activeDevices: activeDevicesSnapshot.size,
              deviceLimit,
            };
          }

          const deviceData: Record<string, unknown> = {
            uid: user.uid,
            role: user.role,
            status: 'active',
            lastSeenAt: FieldValue.serverTimestamp(),
          };

          if (!deviceSnapshot.exists) {
            deviceData.createdAt = FieldValue.serverTimestamp();
          }

          const userAgent = req.headers['user-agent'];
          if (typeof userAgent === 'string') {
            deviceData.userAgent = userAgent.slice(0, 160);
          }

          transaction.set(deviceRef, deviceData, { merge: true });

          return {
            authorized: true,
            activeDevices: alreadyActive
              ? activeDevicesSnapshot.size
              : activeDevicesSnapshot.size + 1,
            deviceLimit,
          };
        });

        if (!result.authorized) {
          res.status(result.revoked ? 403 : 409).json({
            code: result.revoked ? 'DEVICE_REVOKED' : 'DEVICE_LIMIT_REACHED',
            message: result.revoked
              ? 'Este aparelho foi revogado pelo administrador.'
              : 'Limite de aparelhos autorizados atingido. É necessário revogar um aparelho antes de autorizar outro.',
            activeDevices: result.activeDevices,
            deviceLimit: result.deviceLimit,
          });
          return;
        }

        const authorization = createDeviceAuthorizationToken(
          user.uid,
          user.role,
          deviceId,
        );

        res.json({
          authorized: true,
          role: user.role,
          activeDevices: result.activeDevices,
          deviceLimit: result.deviceLimit,
          ...authorization,
        });
      } catch (error) {
        console.error('[Dispositivos] Erro no registro:', error);
        res.status(500).json({
          message: 'Não foi possível registrar este aparelho.',
        });
      }
    },
  );

  // Confere se o aparelho continua autorizado no servidor.
  router.post(
    '/check',
    authenticateDeviceRequest,
    async (req: AuthenticatedDeviceRequest, res: Response) => {
      try {
        const user = req.deviceUser;

        if (!user) {
          res.status(401).json({ message: 'Autenticação obrigatória.' });
          return;
        }

        const installationId = req.body?.installationId;

        if (
          typeof installationId !== 'string' ||
          !/^c[A-Za-z0-9_-]{21}$/.test(installationId)
        ) {
          res.status(400).json({ message: 'Identificador de instalação inválido.' });
          return;
        }

        const { db } = getFirebaseAdmin();
        const deviceId = hashInstallationId(installationId);

        const deviceRef = db
          .collection(DEVICE_COLLECTION)
          .doc(user.uid)
          .collection('devices')
          .doc(deviceId);

        const deviceSnapshot = await deviceRef.get();

        if (!deviceSnapshot.exists) {
          res.status(403).json({
            authorized: false,
            code: 'DEVICE_NOT_AUTHORIZED',
            message: 'Este aparelho ainda não está autorizado.',
          });
          return;
        }

        if (deviceSnapshot.data()?.status !== 'active') {
          res.status(403).json({
            authorized: false,
            code: 'DEVICE_REVOKED',
            message: 'Este aparelho não está mais autorizado.',
          });
          return;
        }

        await deviceRef.update({
          lastSeenAt: FieldValue.serverTimestamp(),
        });

        const authorization = createDeviceAuthorizationToken(
          user.uid,
          user.role,
          deviceId,
        );

        res.json({
          authorized: true,
          role: user.role,
          ...authorization,
        });
      } catch (error) {
        console.error('[Dispositivos] Erro ao verificar aparelho:', error);
        res.status(500).json({
          message: 'Não foi possível verificar a autorização deste aparelho.',
        });
      }
    },
  );
  // Lista os aparelhos de um perfil. Somente o ADM pode consultar.
  router.get(
    '/:uid',
    authenticateDeviceRequest,
    async (req: AuthenticatedDeviceRequest, res: Response) => {
      try {
        if (req.deviceUser?.role !== 'admin') {
          res.status(403).json({ message: 'Somente o ADM pode consultar aparelhos.' });
          return;
        }

        const targetUid = req.params.uid;

        if (!/^[A-Za-z0-9_-]{1,128}$/.test(targetUid)) {
          res.status(400).json({ message: 'Identificador de perfil inválido.' });
          return;
        }

        const { db } = getFirebaseAdmin();
        const snapshot = await db
          .collection(DEVICE_COLLECTION)
          .doc(targetUid)
          .collection('devices')
          .get();

        const devices = snapshot.docs.map((document) => {
          const data = document.data();

          const formatDate = (value: unknown) => {
            if (
              value &&
              typeof value === 'object' &&
              'toDate' in value &&
              typeof value.toDate === 'function'
            ) {
              return value.toDate().toISOString();
            }
            return null;
          };

          return {
            deviceId: document.id,
            status: data.status || 'unknown',
            role: data.role || null,
            createdAt: formatDate(data.createdAt),
            lastSeenAt: formatDate(data.lastSeenAt),
            revokedAt: formatDate(data.revokedAt),
            userAgent: data.userAgent || null,
          };
        });

        res.json({ uid: targetUid, devices });
      } catch (error) {
        console.error('[Dispositivos] Erro ao consultar aparelhos:', error);
        res.status(500).json({ message: 'Não foi possível consultar os aparelhos.' });
      }
    },
  );

  // Revoga somente o aparelho indicado, preservando o perfil e seus dados.
  router.post(
    '/:uid/:deviceId/revoke',
    authenticateDeviceRequest,
    async (req: AuthenticatedDeviceRequest, res: Response) => {
      try {
        if (req.deviceUser?.role !== 'admin') {
          res.status(403).json({ message: 'Somente o ADM pode revogar aparelhos.' });
          return;
        }

        const targetUid = req.params.uid;
        const deviceId = req.params.deviceId;

        if (!/^[A-Za-z0-9_-]{1,128}$/.test(targetUid)) {
          res.status(400).json({ message: 'Identificador de perfil inválido.' });
          return;
        }

        if (!/^[a-f0-9]{64}$/i.test(deviceId)) {
          res.status(400).json({ message: 'Identificador de aparelho inválido.' });
          return;
        }

        const { db } = getFirebaseAdmin();
        const deviceRef = db
          .collection(DEVICE_COLLECTION)
          .doc(targetUid)
          .collection('devices')
          .doc(deviceId);

        const result = await db.runTransaction(async (transaction) => {
          const deviceSnapshot = await transaction.get(deviceRef);

          if (!deviceSnapshot.exists) {
            return 'not_found';
          }

          if (deviceSnapshot.data()?.status !== 'active') {
            return 'not_active';
          }

          transaction.update(deviceRef, {
            status: 'revoked',
            revokedAt: FieldValue.serverTimestamp(),
            revokedByUid: req.deviceUser!.uid,
          });

          return 'revoked';
        });

        if (result === 'not_found') {
          res.status(404).json({ message: 'Aparelho não encontrado.' });
          return;
        }

        if (result === 'not_active') {
          res.status(409).json({ message: 'Este aparelho não está ativo.' });
          return;
        }

        res.json({
          revoked: true,
          message: 'Aparelho revogado com sucesso.',
        });
      } catch (error) {
        console.error('[Dispositivos] Erro ao revogar aparelho:', error);
        res.status(500).json({ message: 'Não foi possível revogar o aparelho.' });
      }
    },
  );

  return router;
}







