import {
  calculateServiceFinancialBalance,
} from './src/utils/financeCalculations';

import type {
  FinanceSettings,
  FinancialPaymentRecord,
  MaterialPurchaseRecord,
  ServiceRecord,
} from './src/types';

const settings: FinanceSettings = {
  enabled: false,
  ratePercent: 38,
  intervalDays: 30,
};

const service = {
  id: 'teste-servico-1',
  storeId: 'teste-loja-1',
  storeName: 'Loja de teste',
  storeCnpj: '',
  date: '2026-01-01',
  valueCharged: 500,
  valuePaid: 50,
  valueDebit: 200,
} as ServiceRecord;

const purchase = {
  id: 'compra-1',
  serviceId: service.id,
  storeId: service.storeId,
  baseAmount: 1000,
  description: 'Material de teste',
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
  adjustments: [],
} as MaterialPurchaseRecord;

const payments = [
  {
    id: 'pagamento-1',
    storeId: service.storeId,
    amount: 350,
    method: 'PIX',
    date: '2026-12-20',
    recordedAt: '2026-12-20T12:00:00.000Z',
    allocations: [
      {
        id: 'alocacao-1',
        paymentId: 'pagamento-1',
        serviceId: service.id,
        storeId: service.storeId,
        sourceType: 'labor',
        sourceId: service.id,
        sourceDate: service.date,
        amount: 100,
      },
      {
        id: 'alocacao-2',
        paymentId: 'pagamento-1',
        serviceId: service.id,
        storeId: service.storeId,
        sourceType: 'legacy_debit',
        sourceId: service.id,
        sourceDate: service.date,
        amount: 50,
      },
      {
        id: 'alocacao-3',
        paymentId: 'pagamento-1',
        serviceId: service.id,
        storeId: service.storeId,
        sourceType: 'material_purchase',
        sourceId: purchase.id,
        sourceDate: purchase.createdAt,
        amount: 200,
      },
    ],
  },
] as FinancialPaymentRecord[];

const result = calculateServiceFinancialBalance(
  service,
  [purchase],
  payments,
  settings,
  '2026-12-26T12:00:00.000Z'
);

const expected = {
  laborBalance: 400,
  legacyMaterialBalance: 150,
  newMaterialBalance: 800,
  materialBalance: 950,
  totalDue: 1350,
  historicalUncategorizedReceipts: 50,
};

console.log('\n===== SALDOS CALCULADOS =====');
console.log(JSON.stringify(result, null, 2));

console.log('\n===== TESTES =====');

for (const [key, expectedValue] of Object.entries(expected)) {
  const actual = result[key as keyof typeof result];

  if (actual !== expectedValue) {
    throw new Error(
      `${key}: esperado ${expectedValue}, recebido ${actual}`
    );
  }

  console.log(`APROVADO: ${key} = ${actual}`);
}

if (result.totalAllocated !== 350) {
  throw new Error(
    `totalAllocated: esperado 350, recebido ${result.totalAllocated}`
  );
}

console.log('APROVADO: totalAllocated = 350');

const laborOnlyPayment = [
  {
    ...payments[0],
    allocations: [payments[0].allocations[0]],
  },
] as FinancialPaymentRecord[];

const laborOnlyResult = calculateServiceFinancialBalance(
  service,
  [purchase],
  laborOnlyPayment,
  settings,
  '2026-12-26T12:00:00.000Z'
);

if (
  laborOnlyResult.materialBalance !== 1200 ||
  laborOnlyResult.laborBalance !== 400
) {
  throw new Error('Pagamento de mão de obra alterou indevidamente os materiais.');
}

console.log('APROVADO: pagamento de mão de obra não abate materiais.');

console.log('\nTODOS OS TESTES CONCLUÍDOS COM SUCESSO.');
// TESTE: PAGAMENTO SOMENTE DE MATERIAL
const materialOnlyPayment = [
  {
    ...payments[0],
    allocations: [payments[0].allocations[2]],
  },
] as FinancialPaymentRecord[];

const materialOnlyResult = calculateServiceFinancialBalance(
  service,
  [purchase],
  materialOnlyPayment,
  settings,
  '2026-12-26T12:00:00.000Z'
);

if (
  materialOnlyResult.laborBalance !== 500 ||
  materialOnlyResult.materialBalance !== 1000
) {
  throw new Error('Pagamento de material alterou indevidamente a mão de obra.');
}

console.log('APROVADO: pagamento de material não abate mão de obra.');

// TESTE: BLOQUEIO DE PAGAMENTO ACIMA DO SALDO
const excessivePayment = [
  {
    ...payments[0],
    allocations: [
      {
        ...payments[0].allocations[0],
        amount: 600,
      },
    ],
  },
] as FinancialPaymentRecord[];

let excessivePaymentBlocked = false;

try {
  calculateServiceFinancialBalance(
    service,
    [purchase],
    excessivePayment,
    settings,
    '2026-12-26T12:00:00.000Z'
  );
} catch {
  excessivePaymentBlocked = true;
}

if (!excessivePaymentBlocked) {
  throw new Error('Pagamento acima do saldo não foi bloqueado.');
}

console.log('APROVADO: pagamento acima do saldo bloqueado.');
console.log('\nTODOS OS TESTES FINANCEIROS APROVADOS.');

// TESTE: ISOLAMENTO ENTRE LOJAS
const paymentFromOtherStore = {
  ...payments[0],
  id: 'pagamento-outra-loja',
  storeId: 'outra-loja',
  allocations: [
    {
      ...payments[0].allocations[0],
      id: 'alocacao-outra-loja',
      paymentId: 'pagamento-outra-loja',
      storeId: 'outra-loja',
      amount: 100,
    },
  ],
} as FinancialPaymentRecord;

const otherStorePaymentResult = calculateServiceFinancialBalance(
  service,
  [purchase],
  [...payments, paymentFromOtherStore],
  settings,
  '2026-12-26T12:00:00.000Z'
);

if (otherStorePaymentResult.laborBalance !== 400) {
  throw new Error(
    `Pagamento de outra loja foi contabilizado: saldo ${otherStorePaymentResult.laborBalance}`
  );
}

console.log('APROVADO: pagamento de outra loja não reduz o saldo desta loja.');

// TESTE: LOJA DA ALOCAÇÃO DIFERENTE DA LOJA DO PAGAMENTO
const mismatchedAllocationPayment = {
  ...payments[0],
  id: 'pagamento-alocacao-inconsistente',
  allocations: [
    {
      ...payments[0].allocations[0],
      id: 'alocacao-loja-divergente',
      paymentId: 'pagamento-alocacao-inconsistente',
      storeId: 'outra-loja',
      amount: 100,
    },
  ],
} as FinancialPaymentRecord;

const mismatchedAllocationResult = calculateServiceFinancialBalance(
  service,
  [purchase],
  [...payments, mismatchedAllocationPayment],
  settings,
  '2026-12-26T12:00:00.000Z'
);

if (mismatchedAllocationResult.laborBalance !== 400) {
  throw new Error(
    `Alocação de outra loja foi contabilizada: saldo ${mismatchedAllocationResult.laborBalance}`
  );
}

console.log('APROVADO: alocação de outra loja é ignorada.');

console.log('\nTODOS OS TESTES DE ISOLAMENTO APROVADOS.');
