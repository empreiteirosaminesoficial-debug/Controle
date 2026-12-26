import { getId, getInstallations } from 'firebase/installations';
import { app, auth, getFirebaseAuthHeaders } from '../lib/firebase';

export type DeviceAuthorizationResult = {
  authorized: boolean;
  configured: boolean;
  code?: string;
  message?: string;
  role?: 'admin' | 'client';
  activeDevices?: number;
  deviceLimit?: number;
};

const DEVICE_API_URL = (
  import.meta.env.VITE_DEVICE_API_URL || ''
).replace(/\/+$/, '');

async function getInstallationId(): Promise<string> {
  return getId(getInstallations(app));
}

async function requestDeviceEndpoint(
  endpoint: 'register' | 'check',
): Promise<DeviceAuthorizationResult> {
  if (!DEVICE_API_URL) {
    return {
      authorized: false,
      configured: false,
      code: 'DEVICE_API_NOT_CONFIGURED',
      message: 'O serviço de autorização de aparelhos ainda não está configurado.',
    };
  }

  if (!auth.currentUser) {
    return {
      authorized: false,
      configured: true,
      code: 'AUTH_REQUIRED',
      message: 'É necessário entrar com a conta Google.',
    };
  }

  try {
    const installationId = await getInstallationId();
    const authHeaders = await getFirebaseAuthHeaders();

    if (!authHeaders.Authorization) {
      return {
        authorized: false,
        configured: true,
        code: 'AUTH_REQUIRED',
        message: 'Não foi possível obter a autenticação Firebase.',
      };
    }

    const response = await fetch(
      `${DEVICE_API_URL}/api/devices/${endpoint}`,
      {
        method: 'POST',
        headers: {
          ...authHeaders,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ installationId }),
      },
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        authorized: false,
        configured: true,
        code: data.code || 'DEVICE_AUTHORIZATION_FAILED',
        message: data.message || 'Não foi possível validar este aparelho.',
        activeDevices: data.activeDevices,
        deviceLimit: data.deviceLimit,
      };
    }

    return {
      authorized: data.authorized === true,
      configured: true,
      role: data.role,
      activeDevices: data.activeDevices,
      deviceLimit: data.deviceLimit,
    };
  } catch (error) {
    console.error('[Dispositivos] Falha na comunicação:', error);

    return {
      authorized: false,
      configured: true,
      code: 'DEVICE_API_UNAVAILABLE',
      message: 'Não foi possível comunicar com o servidor de autorização.',
    };
  }
}

export function registerCurrentDevice(): Promise<DeviceAuthorizationResult> {
  return requestDeviceEndpoint('register');
}

export function checkCurrentDevice(): Promise<DeviceAuthorizationResult> {
  return requestDeviceEndpoint('check');
}
