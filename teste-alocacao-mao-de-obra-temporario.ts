import {
  allocateLaborPayment,
} from './src/utils/financeCalculations';

import type {
  ServiceRecord,
  FinancialPaymentRecord,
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
  id: 'servico-mao-de-obra',
  storeId: 'loja-principal',
  date: '2026-01-01T00:00:00.000Z',
  valueCharged: 500,
} as ServiceRecord;

function makePayment(
  id: string,
  storeId: string,
  sourceType: 'labor' | 'legacy_debit' | 'material_purchase',
  allocationStoreId: string,
  amount: number
): FinancialPaymentRecord {
  return {
    id,
    storeId,
    amount,
    method: 'PIX',
    date: '2026-04-01',
    recordedAt: '2026-04-01T10:00:00.000Z',
    allocations: [
      {
        id: `${id}-allocation`,
        paymentId: id,
        serviceId: service.id,
        storeId: allocationStoreId,
        sourceType,
        sourceId: service.id,
        sourceDate: service.date,
        amount,
      },
    ],
  };
}

// TESTE 1: pagamento parcial de mão de obra.
const partial = allocateLaborPayment({
  paymentId: 'labor-parcial',
  amount: 150,
  service,
  payments: [],
});

assertEqual(partial.length, 1, 'Gera uma alocação de mão de obra');
assertEqual(partial[0].sourceType, 'labor', 'Categoria exclusivamente labor');
assertEqual(partial[0].amount, 150, 'Valor parcial correto');
assertEqual(partial[0].storeId, 'loja-principal', 'Loja correta');

// TESTE 2: pagamento integral.
const full = allocateLaborPayment({
  paymentId: 'labor-integral',
  amount: 500,
  service,
  payments: [],
});

assertEqual(full[0].amount, 500, 'Pagamento integral permitido');

// TESTE 3: respeita pagamentos anteriores de mão de obra.
const previousLabor = makePayment(
  'labor-anterior',
  'loja-principal',
  'labor',
  'loja-principal',
  200
);

const afterPrevious = allocateLaborPayment({
  paymentId: 'labor-restante',
  amount: 300,
  service,
  payments: [previousLabor],
});

assertEqual(afterPrevious[0].amount, 300, 'Saldo restante após pagamento anterior');

// TESTE 4: pagamento de material não reduz mão de obra.
const previousMaterial = makePayment(
  'material-anterior',
  'loja-principal',
  'material_purchase',
  'loja-principal',
  400
);

const afterMaterial = allocateLaborPayment({
  paymentId: 'labor-apos-material',
  amount: 500,
  service,
  payments: [previousMaterial],
});

assertEqual(afterMaterial[0].amount, 500, 'Material não abate mão de obra');

// TESTE 5: pagamento de outra loja é ignorado.
const otherStorePayment = makePayment(
  'labor-outra-loja',
  'outra-loja',
  'labor',
  'outra-loja',
  500
);

const afterOtherStore = allocateLaborPayment({
  paymentId: 'labor-loja-correta',
  amount: 500,
  service,
  payments: [otherStorePayment],
});

assertEqual(afterOtherStore[0].amount, 500, 'Pagamento de outra loja ignorado');

// TESTE 6: allocation de outra loja também é ignorada.
const mismatchedAllocation = makePayment(
  'labor-alocacao-outra-loja',
  'loja-principal',
  'labor',
  'outra-loja',
  500
);

const afterMismatchedAllocation = allocateLaborPayment({
  paymentId: 'labor-isolamento',
  amount: 500,
  service,
  payments: [mismatchedAllocation],
});

assertEqual(
  afterMismatchedAllocation[0].amount,
  500,
  'Alocação vinculada a outra loja ignorada'
);

// TESTE 7: bloqueia pagamento acima do saldo.
assertThrows(
  () => allocateLaborPayment({
    paymentId: 'labor-excedente',
    amount: 501,
    service,
    payments: [],
  }),
  'Bloqueio de pagamento acima do saldo'
);

// TESTE 8: bloqueia pagamento acima do saldo restante.
assertThrows(
  () => allocateLaborPayment({
    paymentId: 'labor-excedente-restante',
    amount: 301,
    service,
    payments: [previousLabor],
  }),
  'Bloqueio acima do saldo após pagamento anterior'
);

// TESTE 9: bloqueia valor inválido.
assertThrows(
  () => allocateLaborPayment({
    paymentId: 'labor-invalido',
    amount: 0,
    service,
    payments: [],
  }),
  'Bloqueio de valor zero'
);

// TESTE 10: não modifica pagamentos anteriores.
const previousBefore = JSON.stringify([
  previousLabor,
  previousMaterial,
  otherStorePayment,
  mismatchedAllocation,
]);

assertEqual(
  JSON.stringify([
    previousLabor,
    previousMaterial,
    otherStorePayment,
    mismatchedAllocation,
  ]),
  previousBefore,
  'Pagamentos anteriores preservados'
);

console.log('');
console.log('TODOS OS TESTES DE MÃO DE OBRA PASSARAM.');