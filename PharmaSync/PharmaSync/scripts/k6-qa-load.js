import http from 'k6/http';
import { check } from 'k6';

// QA1 / QA3 / QA5 k6 Load & Sync Benchmark Script
export const options = {
  vus: 10,
  iterations: 500,
  thresholds: {
    http_req_duration: ['p(95)<300'], // QA3: < 300ms p95
  },
};

const HEAD_OFFICE_URL = __ENV.HEAD_OFFICE_URL || 'http://localhost:8080';
const BRANCH_KEY = __ENV.BRANCH_API_KEY || 'branch-secret-key';

export default function () {
  const opId = `OP-K6-${__VU}-${__ITER}`;
  const payload = JSON.stringify({
    branchId: 'BR-DHK-01',
    reportedLogicalClock: __ITER + 1000,
    pendingRemaining: 0,
    operations: [
      {
        opId,
        branchId: 'BR-DHK-01',
        logicalClock: __ITER + 1000,
        createdAt: new Date().toISOString(),
        type: 'SALE',
        payload: {
          receiptNumber: `RCP-K6-${__VU}-${__ITER}`,
          region: 'Dhaka Metro',
          items: [
            {
              medicineId: 'MED-PARA-500',
              brandName: 'Napa Extra',
              batchNumber: 'NAP-27A',
              expiryDate: '2027-12-01',
              unit: 'TABLET',
              quantityInUnit: 2,
              tabletsCount: 2,
              unitPricePerTablet: 0.08,
              prescriptionOnly: false,
            },
          ],
        },
      },
    ],
  });

  const res = http.post(`${HEAD_OFFICE_URL}/api/v1/sync/push`, payload, {
    headers: {
      'Content-Type': 'application/json',
      'X-Branch-Key': BRANCH_KEY,
    },
  });

  check(res, {
    'sync push status 200': (r) => r.status === 200,
  });
}
