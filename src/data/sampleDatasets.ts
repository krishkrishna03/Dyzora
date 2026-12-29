import { DataRow } from '../types/analytics';
import { ParsedDatasetPayload } from './dataParser';

export interface SampleDatasetMeta {
  id: string;
  name: string;
  description: string;
  rowCount: number;
  columnCount: number;
  category: string;
  build: () => ParsedDatasetPayload;
}

function seededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildGlobalRetailSales(): ParsedDatasetPayload {
  const rand = seededRandom(4201);
  const regions = ['North America', 'Europe', 'Asia Pacific', 'Latin America'];
  const regionWeights = [0.38, 0.28, 0.24, 0.1];
  const categories = ['Cloud Software', 'Enterprise Hardware', 'Analytics Add-ons', 'Support Plans'];
  const channels = ['Direct Sales', 'Partner Network', 'Self-Serve Web', 'Marketplace'];
  const segments = ['Enterprise', 'Mid-Market', 'SMB'];

  const rows: DataRow[] = [];
  const start = new Date('2025-01-01T00:00:00Z').getTime();
  const end = new Date('2026-11-30T00:00:00Z').getTime();

  for (let i = 0; i < 1200; i++) {
    const r = rand();
    let region = regions[0];
    let acc = 0;
    for (let k = 0; k < regions.length; k++) {
      acc += regionWeights[k];
      if (r <= acc) {
        region = regions[k];
        break;
      }
    }
    const category = categories[Math.floor(rand() * categories.length)];
    const channel = channels[Math.floor(rand() * channels.length)];
    const segment = segments[Math.floor(rand() * segments.length)];
    const t = start + rand() * (end - start);
    const d = new Date(t);
    const monthTrend = 1 + ((d.getUTCFullYear() - 2025) * 12 + d.getUTCMonth()) * 0.025;
    const units = Math.max(1, Math.round((1 + rand() * 14) * (segment === 'Enterprise' ? 2.4 : 1)));
    const unitPrice =
      category === 'Enterprise Hardware'
        ? 950 + rand() * 650
        : category === 'Cloud Software'
          ? 420 + rand() * 380
          : category === 'Analytics Add-ons'
            ? 240 + rand() * 180
            : 140 + rand() * 110;
    const discountRate = rand() < 0.04 ? 0.35 : Number((rand() * 0.18).toFixed(2));
    const revenue = Number((units * unitPrice * (1 - discountRate) * monthTrend).toFixed(2));
    const costRatio = category === 'Enterprise Hardware' ? 0.54 : 0.24;
    const cost = Number((revenue * (costRatio + rand() * 0.08)).toFixed(2));
    const profit = Number((revenue - cost).toFixed(2));
    const isRenewed = rand() > 0.22 ? 'Yes' : 'No';

    rows.push({
      Order_ID: `ORD-${10000 + i}`,
      Order_Date: d.toISOString().split('T')[0],
      Region: region,
      Category: category,
      Segment: segment,
      Channel: channel,
      Units_Sold: units,
      Revenue: revenue,
      Cost: cost,
      Profit: profit,
      Discount_Pct: Number((discountRate * 100).toFixed(1)),
      Renewed: isRenewed,
    });
  }

  return {
    name: 'Global Retail & SaaS Orders',
    fileNames: ['global_retail_orders_2025_2026.csv'],
    fileSizeBytes: 142800,
    totalRows: rows.length,
    sampleRows: rows,
    previewRows: rows.slice(0, 50),
    columnNames: Object.keys(rows[0]),
  };
}

function buildSaasTelemetryMetrics(): ParsedDatasetPayload {
  const rand = seededRandom(8813);
  const plans = ['Starter', 'Growth', 'Scale', 'Enterprise'];
  const countries = ['United States', 'United Kingdom', 'Germany', 'Canada', 'Japan', 'Australia'];
  const acquisition = ['Organic Search', 'Product Referral', 'Paid Social', 'Outbound'];

  const rows: DataRow[] = [];
  const baseDate = new Date('2025-06-01T00:00:00Z').getTime();

  for (let i = 0; i < 720; i++) {
    const planIdx = rand() < 0.42 ? 0 : rand() < 0.75 ? 1 : rand() < 0.92 ? 2 : 3;
    const plan = plans[planIdx];
    const country = countries[Math.floor(rand() * countries.length)];
    const source = acquisition[Math.floor(rand() * acquisition.length)];
    const signupDate = new Date(baseDate + rand() * 520 * 86400000);
    const seats = planIdx === 0 ? 2 + Math.floor(rand() * 4) : planIdx === 1 ? 6 + Math.floor(rand() * 14) : planIdx === 2 ? 20 + Math.floor(rand() * 35) : 60 + Math.floor(rand() * 140);
    const mrr = Number((seats * (planIdx === 0 ? 18 : planIdx === 1 ? 26 : planIdx === 2 ? 34 : 42)).toFixed(2));
    const weeklyActiveUsers = Math.min(seats, Math.max(1, Math.round(seats * (0.45 + rand() * 0.5))));
    const npsScore = Math.min(10, Math.max(1, Math.round(6.2 + (weeklyActiveUsers / seats) * 3.1 + (rand() - 0.5) * 2.2)));
    const supportTickets = Math.max(0, Math.round(rand() * (planIdx === 3 ? 6 : 3)));
    const churned = rand() < (planIdx === 0 ? 0.18 : 0.06) ? 'True' : 'False';

    rows.push({
      Workspace_ID: `WS-${5000 + i}`,
      Signup_Date: signupDate.toISOString().split('T')[0],
      Plan_Tier: plan,
      Country: country,
      Acquisition_Channel: source,
      Seats: seats,
      MRR_Amount: mrr,
      Weekly_Active_Users: weeklyActiveUsers,
      NPS_Score: npsScore,
      Support_Tickets: supportTickets,
      Churned: churned,
    });
  }

  return {
    name: 'SaaS Workspace Subscriptions',
    fileNames: ['saas_subscriptions.json'],
    fileSizeBytes: 118400,
    totalRows: rows.length,
    sampleRows: rows,
    previewRows: rows.slice(0, 50),
    columnNames: Object.keys(rows[0]),
  };
}

function buildLogisticsShipments(): ParsedDatasetPayload {
  const rand = seededRandom(1955);
  const hubs = ['Los Angeles Hub', 'Rotterdam Port', 'Singapore Hub', 'Chicago Rail', 'Dallas Depot'];
  const carriers = ['Ocean Freight', 'Air Express', 'Ground Fleet', 'Rail Intermodal'];
  const statuses = ['Delivered', 'In Transit', 'Customs Hold', 'Delayed'];

  const rows: DataRow[] = [];
  const start = new Date('2026-01-05T00:00:00Z').getTime();

  for (let i = 0; i < 840; i++) {
    const hub = hubs[Math.floor(rand() * hubs.length)];
    const carrier = carriers[Math.floor(rand() * carriers.length)];
    const status = rand() < 0.72 ? statuses[0] : rand() < 0.88 ? statuses[1] : rand() < 0.95 ? statuses[2] : statuses[3];
    const shipDate = new Date(start + rand() * 315 * 86400000);
    const weightKg = Number((120 + rand() * 2400).toFixed(1));
    const distanceKm = Math.round(250 + rand() * 6800);
    const freightCost = Number(
      (
        (carrier === 'Air Express' ? 2.4 : carrier === 'Ground Fleet' ? 0.85 : carrier === 'Rail Intermodal' ? 0.55 : 0.35) *
        (weightKg * 0.25 + distanceKm * 0.14)
      ).toFixed(2)
    );
    const transitDays = Math.max(
      1,
      Math.round(
        (carrier === 'Air Express' ? 2 : carrier === 'Ground Fleet' ? 5 : carrier === 'Rail Intermodal' ? 9 : 18) +
          (status === 'Delayed' ? 6 : 0) +
          rand() * 4
      )
    );
    const onTime = transitDays <= (carrier === 'Ocean Freight' ? 20 : 8) ? 'Yes' : 'No';

    rows.push({
      Shipment_ID: `SHP-${80000 + i}`,
      Ship_Date: shipDate.toISOString().split('T')[0],
      Origin_Hub: hub,
      Carrier_Mode: carrier,
      Delivery_Status: status,
      Weight_Kg: weightKg,
      Distance_Km: distanceKm,
      Freight_Cost: freightCost,
      Transit_Days: transitDays,
      On_Time: onTime,
    });
  }

  return {
    name: 'Global Supply Chain Shipments',
    fileNames: ['supply_chain_shipments.xlsx'],
    fileSizeBytes: 96400,
    totalRows: rows.length,
    sampleRows: rows,
    previewRows: rows.slice(0, 50),
    columnNames: Object.keys(rows[0]),
  };
}

export const SAMPLE_DATASETS: SampleDatasetMeta[] = [
  {
    id: 'sample-retail',
    name: 'Global Retail & SaaS Orders',
    description: 'Multi-region revenue, profit, discount rates, and renewal tracking across 1,200 transactions.',
    rowCount: 1200,
    columnCount: 12,
    category: 'Commercial Revenue',
    build: buildGlobalRetailSales,
  },
  {
    id: 'sample-saas',
    name: 'SaaS Workspace Subscriptions',
    description: 'Monthly recurring revenue, seat utilization, NPS scores, and churn across 720 accounts.',
    rowCount: 720,
    columnCount: 11,
    category: 'Product & Growth',
    build: buildSaasTelemetryMetrics,
  },
  {
    id: 'sample-logistics',
    name: 'Global Supply Chain Shipments',
    description: 'Freight costs, transit durations, carrier modes, and hub performance across 840 shipments.',
    rowCount: 840,
    columnCount: 10,
    category: 'Operations & Logistics',
    build: buildLogisticsShipments,
  },
];
