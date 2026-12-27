import {
  allocateMaterialPayment,
} from './src/utils/financeCalculations';

import type {
  ServiceRecord,
  MaterialPurchaseRecord,
  FinancialPaymentRecord,
  FinanceSettings,
} from './src/types';

function assertEqual(actual: unknown, expected: unknown, label: string) {
  if (actual !== expected) {
    throw new Error(
      `${label}: esperado ${String(expected)}, recebido ${String(actual)}`
    );
  }
  console.log(`OK: ${label}`);
}

function assertThrows(action: () => unknown, label: string) {
  let thrown = false;
  try {
    action();
  } catch {
    thrown = true;
  }

  if (!thrown) {
    throw new Error(`${label}: deveria bloquear a operação.`);
  }

  console.log(`OK: ${label}`);
}

const service = {
  id: 'servico-teste',
  storeId: 'loja-principal',
  date: '2026-01-01T00:00:00.000Z',
  valueDebit: 200,
} as ServiceRecord;

const purchases: MaterialPurchaseRecord[] = [
  {
    id: 'compra-antiga',
    serviceId: 'servico-teste',
    storeId: 'loja-principal',
    baseAmount: 300,
    description: 'Compra mais antiga',
    createdAt: '2026-02-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    adjustments: [],
  },
  {
    id: 'compra-recente',
    serviceId: 'servico-teste',
    storeId: 'loja-principal',
    baseAmount: 400,
    description: 'Compra mais recente',
    createdAt: '2026-03-01T00:00:00.000Z',
    updatedAt: '2026-03-01T00:00:00.000Z',
    adjustments: [],
  },
  {
    id: 'compra-outra-loja',
    serviceId: 'servico-teste',
    storeId: 'outra-loja',
    baseAmount: 900,
    description: 'Compra de outra loja',
    createdAt: '2026-01-15T00:00:00.000Z',
    updatedAt: '2026-01-15T00:00:00.000Z',
    adjustments: [],
  },
];

const settings: FinanceSettings = {
  enabled: false,
  ratePercent: 38,
  intervalDays: 30,
};

const previousPayment: FinancialPaymentRecord = {
  id: 'pagamento-anterior',
  storeId: 'loja-principal',
  amount: 100,
  method: 'PIX',
  date: '2026-04-01',
  recordedAt: '2026-04-01T10:00:00.000Z',
  allocations: [
    {
      id: 'alocacao-anterior',
      paymentId: 'pagamento-anterior',
      serviceId: 'servico-teste',
      storeId: 'loja-principal',
      sourceType: 'legacy_debit',
      sourceId: 'servico-teste',
      sourceDate: '2026-01-01T00:00:00.000Z',
      amount: 100,
    },
  ],
};

const purchasesBefore = JSON.stringify(purchases);
const paymentsBefore = JSON.stringify([previousPayment]);

// TESTE 1: respeitar o pagamento anterior e seguir a ordem cronológica.
const result1 = allocateMaterialPayment({
  paymentId: 'pagamento-novo-1',
  amount: 350,
  service,
  purchases,
  payments: [previousPayment],
  settings,
  asOfDate: '2026-04-10T00:00:00.000Z',
});

assertEqual(result1.length, 2, 'Pagamento dividido em duas origens');
assertEqual(result1[0].sourceType, 'legacy_debit', 'Débito legado mais antigo');
assertEqual(result1[0].amount, 100, 'Saldo restante do débito legado');
assertEqual(result1[1].sourceId, 'compra-antiga', 'Compra mais antiga em seguida');
assertEqual(result1[1].amount, 250, 'Valor restante abatido na compra antiga');

// TESTE 2: sem pagamentos anteriores, começar pelo débito legado.
const result2 = allocateMaterialPayment({
  paymentId: 'pagamento-novo-2',
  amount: 450,
  service,
  purchases,
  payments: [],
  settings,
  asOfDate: '2026-04-10T00:00:00.000Z',
});

assertEqual(result2.length, 2, 'Segundo pagamento dividido em duas origens');
assertEqual(result2[0].sourceId, 'servico-teste', 'Débito legado primeiro');
assertEqual(result2[0].amount, 200, 'Débito legado integral');
assertEqual(result2[1].sourceId, 'compra-antiga', 'Compra antiga antes da recente');
assertEqual(result2[1].amount, 250, 'Abatimento parcial da compra antiga');

// TESTE 3: compra de outra loja não pode entrar no rateio.
const result3 = allocateMaterialPayment({
  paymentId: 'pagamento-novo-3',
  amount: 250,
  service,
  purchases,
  payments: [],
  settings,
  asOfDate: '2026-04-10T00:00:00.000Z',
});

const includedOtherStore = result3.some(
  allocation => allocation.sourceId === 'compra-outra-loja'
);

assertEqual(includedOtherStore, false, 'Compra de outra loja ignorada');
assertEqual(
  result3.reduce((sum, allocation) => sum + allocation.amount, 0),
  250,
  'Valor integralmente distribuído'
);

// TESTE 4: bloquear pagamento acima do saldo da loja/serviço.
assertThrows(
  () => allocateMaterialPayment({
    paymentId: 'pagamento-excedente',
    amount: 901,
    service,
    purchases,
    payments: [],
    settings,
    asOfDate: '2026-04-10T00:00:00.000Z',
  }),
  'Bloqueio de pagamento acima do saldo disponível'
);

// TESTE 5: a função não pode modificar compras nem pagamentos anteriores.
assertEqual(
  JSON.stringify(purchases),
  purchasesBefore,
  'Compras originais preservadas'
);

assertEqual(
  JSON.stringify([previousPayment]),
  paymentsBefore,
  'Pagamento anterior preservado'
);

console.log('');
console.log('TODOS OS TESTES DE ALOCAÇÃO CRONOLÓGICA PASSARAM.');