import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { api } from '../lib/api';

type Point = { date: string; orders: number; revenue_npr: number; revenue_usd: number; customers: number; licenses: number };
type Response = { days: Point[]; totals: { orders: number; revenue_npr: number; revenue_usd: number; customers: number; licenses: number } };

function line(values: number[], width = 640, height = 190) {
  if (!values.length) return '';
  const max = Math.max(1, ...values);
  return values.map((value, index) => {
    const x = values.length === 1 ? width / 2 : 12 + (index / (values.length - 1)) * (width - 24);
    const y = height - 12 - (value / max) * (height - 28);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}

export function AdminAnalytics() {
  const [range, setRange] = useState(30);
  const [data, setData] = useState<Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    api.get<Response>(`/admin/analytics?days=${range}`)
      .then(result => { if (active) setData(result); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Analytics could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [range]);

  const series = useMemo(() => ({
    revenueNpr: line(data?.days.map(point => point.revenue_npr) ?? []),
    revenueUsd: line(data?.days.map(point => point.revenue_usd) ?? []),
    orders: line(data?.days.map(point => point.orders) ?? []),
    customers: line(data?.days.map(point => point.customers) ?? [])
  }), [data]);

  return <section className="admin-analytics admin-panel" aria-labelledby="admin-analytics-title">
    <div className="admin-analytics-head">
      <div><h3 id="admin-analytics-title">Platform analytics</h3><p>Revenue, order activity and customer growth from recorded transactions.</p></div>
      <div className="admin-analytics-controls" role="group" aria-label="Analytics date range">
        {[7, 30, 90].map(days => <button key={days} type="button" aria-pressed={range === days} onClick={() => setRange(days)}>{days} days</button>)}
      </div>
    </div>
    {error ? <div className="admin-analytics-error" role="alert">{error}</div> : loading ? <div className="admin-analytics-empty">Loading platform analytics…</div> : !data?.days?.length ? <div className="admin-analytics-empty">No analytics data is available yet.</div> : <>
      <div className="admin-analytics-summary">
        <div><small>Paid revenue · NPR</small><strong>रू {Number(data.totals.revenue_npr).toLocaleString(undefined,{maximumFractionDigits:2})}</strong></div><div><small>Paid revenue · USD</small><strong>$ {Number(data.totals.revenue_usd).toLocaleString(undefined,{maximumFractionDigits:2})}</strong></div>
        <div><small>Orders</small><strong>{data.totals.orders.toLocaleString()}</strong></div>
        <div><small>New customers</small><strong>{data.totals.customers.toLocaleString()}</strong></div>
        <div><small>Licenses issued</small><strong>{data.totals.licenses.toLocaleString()}</strong></div>
      </div>
      <div className="admin-chart-wrap">
        <svg viewBox="0 0 640 210" role="img" aria-label="Trend lines for revenue, orders and customer registrations">
          {[30,70,110,150,190].map(y=><line key={y} x1="12" y1={y} x2="628" y2={y} stroke="currentColor" opacity=".12" strokeDasharray="4 5"/>)}
          <polyline points={series.revenueNpr} fill="none" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
          <polyline points={series.revenueUsd} fill="none" stroke="#0ea5e9" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          <polyline points={series.orders} fill="none" stroke="#16a34a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          <polyline points={series.customers} fill="none" stroke="#a855f7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          <text x="12" y="207" fill="currentColor" opacity=".55" fontSize="10">{data.days[0]?.date}</text>
          <text x="628" y="207" fill="currentColor" opacity=".55" fontSize="10" textAnchor="end">{data.days[data.days.length-1]?.date}</text>
        </svg>
        <div className="admin-chart-legend"><span><i style={{'--legend':'#2563eb'} as CSSProperties}/>NPR revenue</span><span><i style={{'--legend':'#0ea5e9'} as CSSProperties}/>USD revenue</span><span><i style={{'--legend':'#16a34a'} as React.CSSProperties}/>Orders</span><span><i style={{'--legend':'#a855f7'} as React.CSSProperties}/>Customers</span></div>
      </div>
    </>}
  </section>;
}
