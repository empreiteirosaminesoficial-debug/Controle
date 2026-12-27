import type {
  FinanceSettings,
  MaterialPurchaseRecord,
} from '../types';

export interface MaterialBalanceCalculation {
  purchaseId: string;
  baseAmount: number;
  appliedInterest: number;
  projectedInterest: number;
  totalAmount: number;
  completedPeriods: number;
  projectedPeriods: number;
  calculatedAt: string;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function parseDate(value: string): Date {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    throw new Error(`Data financeira inválida: ${value}`);
  }

  return date;
}

function fullPeriodsBetween(
  start: Date,
  end: Date,
  intervalDays: number
): number {
  const elapsedMilliseconds = end.getTime() - start.getTime();

  if (elapsedMilliseconds <= 0) {
    return 0;
  }

  const intervalMilliseconds = intervalDays * 24 * 60 * 60 * 1000;

  return Math.floor(elapsedMilliseconds / intervalMilliseconds);
}

/**
 * Calcula o saldo de uma compra de material sem modificar o registro.
 *
 * Ajustes existentes são preservados como juros já aplicados.
 * A projeção considera somente períodos completos ainda não registrados.
 * Nenhum dado é salvo ou enviado ao Firebase.
 */
export function calculateMaterialPurchaseBalance(
  purchase: MaterialPurchaseRecord,
  settings: FinanceSettings,
  asOfDate: string = new Date().toISOString()
): MaterialBalanceCalculation {
  const calculatedAt = parseDate(asOfDate);
  const createdAt = parseDate(purchase.createdAt);

  if (!Number.isFinite(purchase.baseAmount) || purchase.baseAmount < 0) {
    throw new Error('Valor-base da compra inválido.');
  }

  const intervalDays = settings.intervalDays;
  const ratePercent = settings.ratePercent;

  if (!Number.isFinite(intervalDays) || intervalDays <= 0) {
    throw new Error('Intervalo de juros inválido.');
  }

  if (!Number.isFinite(ratePercent) || ratePercent < 0) {
    throw new Error('Percentual de juros inválido.');
  }

  const adjustments = [...(purchase.adjustments ?? [])].sort(
    (a, b) => parseDate(a.periodEnd).getTime() -
      parseDate(b.periodEnd).getTime()
  );

  let appliedInterest = 0;

  for (const adjustment of adjustments) {
    if (!Number.isFinite(adjustment.amount) || adjustment.amount < 0) {
      throw new Error('Ajuste financeiro registrado inválido.');
    }

    appliedInterest = roundMoney(appliedInterest + adjustment.amount);
  }

  const latestAdjustment = adjustments[adjustments.length - 1];
  const projectionStart = latestAdjustment
    ? parseDate(latestAdjustment.periodEnd)
    : createdAt;

  const projectedPeriods = settings.enabled
    ? fullPeriodsBetween(projectionStart, calculatedAt, intervalDays)
    : 0;

  const currentBalance = roundMoney(purchase.baseAmount + appliedInterest);

  let projectedBalance = currentBalance;

  for (let period = 0; period < projectedPeriods; period += 1) {
    projectedBalance = roundMoney(
      projectedBalance * (1 + ratePercent / 100)
    );
  }

  const projectedInterest = roundMoney(projectedBalance - currentBalance);

  return {
    purchaseId: purchase.id,
    baseAmount: roundMoney(purchase.baseAmount),
    appliedInterest,
    projectedInterest,
    totalAmount: roundMoney(currentBalance + projectedInterest),
    completedPeriods: fullPeriodsBetween(
      createdAt,
      calculatedAt,
      intervalDays
    ),
    projectedPeriods,
    calculatedAt: calculatedAt.toISOString(),
  };
}

// ============================================================
// SALDOS SEPARADOS POR CATEGORIA
// ============================================================

import type {
  FinancialPaymentRecord,
  ServiceRecord,
} from '../types';

export interface ServiceFinancialBalance {
  serviceId: string;
  storeId: string;
  laborTotal: number;
  laborPaid: number;
  laborBalance: number;
  legacyMaterialTotal: number;
  legacyMaterialPaid: number;
  legacyMaterialBalance: number;
  newMaterialTotal: number;
  newMaterialPaid: number;
  newMaterialBalance: number;
  materialTotal: number;
  materialPaid: number;
  materialBalance: number;
  totalDue: number;
  totalAllocated: number;
  historicalUncategorizedReceipts: number;
}

function sumAllocated(
  payments: FinancialPaymentRecord[],
  serviceId: string,
  storeId: string,
  sourceType: 'labor' | 'legacy_debit' | 'material_purchase',
  sourceId: string
): number {
  let total = 0;

  for (const payment of payments) {
    for (const allocation of payment.allocations ?? []) {
      if (
        payment.storeId === storeId &&
        allocation.storeId === storeId &&
        allocation.serviceId === serviceId &&
        allocation.sourceType === sourceType &&
        allocation.sourceId === sourceId
      ) {
        if (!Number.isFinite(allocation.amount) || allocation.amount < 0) {
          throw new Error('Alocação financeira inválida.');
        }

        total = roundMoney(total + allocation.amount);
      }
    }
  }

  return total;
}

/**
 * Calcula os saldos atuais de um serviço por categoria.
 *
 * Importante:
 * - valuePaid e paymentHistory não são usados como abatimentos.
 * - Pagamentos antigos sem categoria são apenas informados separadamente.
 * - valueDebit é preservado como saldo legado, sem acréscimo de 38%.
 * - Somente allocations explícitas de pagamentos financeiros são abatidas.
 * - Nenhum registro é alterado.
 */
export function calculateServiceFinancialBalance(
  service: ServiceRecord,
  purchases: MaterialPurchaseRecord[],
  payments: FinancialPaymentRecord[],
  settings: FinanceSettings,
  asOfDate: string = new Date().toISOString()
): ServiceFinancialBalance {
  const servicePurchases = purchases.filter(
    purchase =>
      purchase.serviceId === service.id &&
      purchase.storeId === service.storeId
  );

  const laborTotal = roundMoney(Math.max(0, service.valueCharged || 0));
  const legacyMaterialTotal = roundMoney(Math.max(0, service.valueDebit || 0));

  const laborPaid = sumAllocated(
    payments,
    service.id,
    service.storeId,
    'labor',
    service.id
  );

  const legacyMaterialPaid = sumAllocated(
    payments,
    service.id,
    service.storeId,
    'legacy_debit',
    service.id
  );

  let newMaterialTotal = 0;
  let newMaterialPaid = 0;

  for (const purchase of servicePurchases) {
    const purchaseBalance = calculateMaterialPurchaseBalance(
      purchase,
      settings,
      asOfDate
    );

    const allocated = sumAllocated(
      payments,
      service.id,
    service.storeId,
      'material_purchase',
      purchase.id
    );

    newMaterialTotal = roundMoney(
      newMaterialTotal + purchaseBalance.totalAmount
    );

    newMaterialPaid = roundMoney(newMaterialPaid + allocated);
  }

  if (laborPaid > laborTotal + 0.009) {
    throw new Error(
      `Pagamentos de mão de obra excedem o valor do serviço ${service.id}.`
    );
  }

  if (legacyMaterialPaid > legacyMaterialTotal + 0.009) {
    throw new Error(
      `Pagamentos excedem o débito legado do serviço ${service.id}.`
    );
  }

  if (newMaterialPaid > newMaterialTotal + 0.009) {
    throw new Error(
      `Pagamentos excedem as compras de material do serviço ${service.id}.`
    );
  }

  const laborBalance = roundMoney(
    Math.max(0, laborTotal - laborPaid)
  );

  const legacyMaterialBalance = roundMoney(
    Math.max(0, legacyMaterialTotal - legacyMaterialPaid)
  );

  const newMaterialBalance = roundMoney(
    Math.max(0, newMaterialTotal - newMaterialPaid)
  );

  const materialTotal = roundMoney(
    legacyMaterialTotal + newMaterialTotal
  );

  const materialPaid = roundMoney(
    legacyMaterialPaid + newMaterialPaid
  );

  const materialBalance = roundMoney(
    legacyMaterialBalance + newMaterialBalance
  );

  const totalDue = roundMoney(
    laborBalance + materialBalance
  );

  return {
    serviceId: service.id,
    storeId: service.storeId,
    laborTotal,
    laborPaid,
    laborBalance,
    legacyMaterialTotal,
    legacyMaterialPaid,
    legacyMaterialBalance,
    newMaterialTotal,
    newMaterialPaid,
    newMaterialBalance,
    materialTotal,
    materialPaid,
    materialBalance,
    totalDue,
    totalAllocated: roundMoney(laborPaid + materialPaid),
    historicalUncategorizedReceipts: roundMoney(
      Math.max(0, service.valuePaid || 0)
    ),
  };
}

// ============================================================
// ALOCAÇÃO CRONOLÓGICA DE PAGAMENTOS DE MATERIAIS
// ============================================================

export interface AllocateMaterialPaymentInput {
  paymentId: string;
  amount: number;
  service: ServiceRecord;
  purchases: MaterialPurchaseRecord[];
  payments: FinancialPaymentRecord[];
  settings: FinanceSettings;
  asOfDate?: string;
}

/**
 * Distribui um pagamento de materiais pelas origens mais antigas.
 *
 * Ordem:
 * 1. Débito legado do serviço (service.date).
 * 2. Compras novas em ordem cronológica (createdAt).
 *
 * Respeita os pagamentos anteriormente alocados e o isolamento
 * por loja. Não altera registros nem salva dados.
 */
export function allocateMaterialPayment(
  input: AllocateMaterialPaymentInput
): import('../types').PaymentAllocationRecord[] {
  const {
    paymentId,
    service,
    purchases,
    payments,
    settings,
  } = input;

  const asOfDate = input.asOfDate ?? new Date().toISOString();

  parseDate(asOfDate);
  parseDate(service.date);

  if (!paymentId || !paymentId.trim()) {
    throw new Error('Identificador do pagamento obrigatório.');
  }

  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Valor do pagamento de materiais inválido.');
  }

  const requestedAmount = roundMoney(input.amount);

  if (requestedAmount <= 0) {
    throw new Error('O valor do pagamento deve ser maior que zero.');
  }

  interface MaterialSource {
    sourceType: 'legacy_debit' | 'material_purchase';
    sourceId: string;
    sourceDate: string;
    total: number;
    alreadyPaid: number;
  }

  const sources: MaterialSource[] = [];

  // Débito legado: nunca aplicar juros novamente.
  const legacyTotal = roundMoney(
    Math.max(0, service.valueDebit || 0)
  );

  const legacyPaid = sumAllocated(
    payments,
    service.id,
    service.storeId,
    'legacy_debit',
    service.id
  );

  if (legacyPaid > legacyTotal + 0.009) {
    throw new Error('Pagamentos excedem o débito legado.');
  }

  if (legacyTotal > 0) {
    sources.push({
      sourceType: 'legacy_debit',
      sourceId: service.id,
      sourceDate: service.date,
      total: legacyTotal,
      alreadyPaid: legacyPaid,
    });
  }

  // Compras novas: juros calculados conforme as configurações.
  const servicePurchases = purchases.filter(
    purchase =>
      purchase.serviceId === service.id &&
      purchase.storeId === service.storeId
  );

  for (const purchase of servicePurchases) {
    parseDate(purchase.createdAt);

    const balance = calculateMaterialPurchaseBalance(
      purchase,
      settings,
      asOfDate
    );

    const alreadyPaid = sumAllocated(
      payments,
      service.id,
      service.storeId,
      'material_purchase',
      purchase.id
    );

    if (alreadyPaid > balance.totalAmount + 0.009) {
      throw new Error(
        `Pagamentos excedem a compra de material ${purchase.id}.`
      );
    }

    if (balance.totalAmount > 0) {
      sources.push({
        sourceType: 'material_purchase',
        sourceId: purchase.id,
        sourceDate: purchase.createdAt,
        total: balance.totalAmount,
        alreadyPaid,
      });
    }
  }

  // Mais antiga primeiro; desempate determinístico.
  sources.sort((a, b) => {
    const dateDifference =
      parseDate(a.sourceDate).getTime() -
      parseDate(b.sourceDate).getTime();

    if (dateDifference !== 0) {
      return dateDifference;
    }

    const typeDifference = a.sourceType.localeCompare(b.sourceType);

    if (typeDifference !== 0) {
      return typeDifference;
    }

    return a.sourceId.localeCompare(b.sourceId);
  });

  const availableTotal = roundMoney(
    sources.reduce(
      (total, source) =>
        total + Math.max(0, source.total - source.alreadyPaid),
      0
    )
  );

  if (requestedAmount > availableTotal + 0.009) {
    throw new Error(
      `Pagamento de materiais excede o saldo disponível: R$ ${availableTotal.toFixed(2)}.`
    );
  }

  let remaining = requestedAmount;
  const allocations: import('../types').PaymentAllocationRecord[] = [];

  for (const source of sources) {
    if (remaining <= 0) {
      break;
    }

    const sourceBalance = roundMoney(
      Math.max(0, source.total - source.alreadyPaid)
    );

    if (sourceBalance <= 0) {
      continue;
    }

    const allocatedAmount = roundMoney(
      Math.min(remaining, sourceBalance)
    );

    if (allocatedAmount <= 0) {
      continue;
    }

    allocations.push({
      id: `${paymentId}-material-${allocations.length + 1}`,
      paymentId,
      serviceId: service.id,
      storeId: service.storeId,
      sourceType: source.sourceType,
      sourceId: source.sourceId,
      sourceDate: source.sourceDate,
      amount: allocatedAmount,
    });

    remaining = roundMoney(remaining - allocatedAmount);
  }

  if (remaining > 0.009) {
    throw new Error(
      'Não foi possível distribuir integralmente o pagamento.'
    );
  }

  return allocations;
}

// ============================================================
// ALOCAÇÃO DE PAGAMENTOS DE MÃO DE OBRA
// ============================================================

export interface AllocateLaborPaymentInput {
  paymentId: string;
  amount: number;
  service: ServiceRecord;
  payments: FinancialPaymentRecord[];
}

/**
 * Gera a alocação de um pagamento exclusivamente para mão de obra.
 *
 * Não utiliza débitos antigos, compras de materiais ou juros.
 * Considera somente alocações da mesma loja e do mesmo serviço.
 * Não modifica registros e não salva dados.
 */
export function allocateLaborPayment(
  input: AllocateLaborPaymentInput
): import('../types').PaymentAllocationRecord[] {
  const {
    paymentId,
    amount,
    service,
    payments,
  } = input;

  if (!paymentId || !paymentId.trim()) {
    throw new Error('Identificador do pagamento obrigatório.');
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Valor do pagamento de mão de obra inválido.');
  }

  if (!Number.isFinite(service.valueCharged) || service.valueCharged < 0) {
    throw new Error('Valor total da mão de obra inválido.');
  }

  parseDate(service.date);

  const requestedAmount = roundMoney(amount);

  if (requestedAmount <= 0) {
    throw new Error('O valor do pagamento deve ser maior que zero.');
  }

  const laborTotal = roundMoney(service.valueCharged);

  const laborPaid = sumAllocated(
    payments,
    service.id,
    service.storeId,
    'labor',
    service.id
  );

  if (laborPaid > laborTotal + 0.009) {
    throw new Error('Pagamentos excedem o valor total da mão de obra.');
  }

  const laborBalance = roundMoney(
    Math.max(0, laborTotal - laborPaid)
  );

  if (requestedAmount > laborBalance + 0.009) {
    throw new Error(
      `Pagamento de mão de obra excede o saldo disponível: R$ ${laborBalance.toFixed(2)}.`
    );
  }

  return [
    {
      id: `${paymentId}-labor-1`,
      paymentId,
      serviceId: service.id,
      storeId: service.storeId,
      sourceType: 'labor',
      sourceId: service.id,
      sourceDate: service.date,
      amount: requestedAmount,
    },
  ];
}
