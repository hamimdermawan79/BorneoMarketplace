import {useEffect,useState} from 'react';
import {api,download} from './api';
import {PdfOrientationDialog} from './PdfOrientationDialog';
import {ReportTable,type ReportRow as Row} from './ReportTable';
const number=(v:string|number)=>Number(v).toLocaleString('id-ID',{maximumFractionDigits:2});
const monthLabel=(v:string)=>new Date(`${v}-01T12:00:00`).toLocaleDateString('id-ID',{month:'long',year:'numeric'});
export function ReportsView(){
  const now=new Date();const initial=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  const[from,setFrom]=useState(initial);const[to,setTo]=useState(initial);const[rows,setRows]=useState<Row[]>([]);const[loading,setLoading]=useState(true);const[error,setError]=useState('');const[exporting,setExporting]=useState(false);const[loadedQuery,setLoadedQuery]=useState('');
  const[kitchenId,setKitchenId]=useState('');const[kitchens,setKitchens]=useState<{id:string;name:string}[]>([]);
  const [pdfChoice,setPdfChoice]=useState(false);
  // Keep the chooser scoped to this report and preserve native dialog focus handling.
  useEffect(()=>{setPdfChoice(false)},[from,to,kitchenId]);
  useEffect(()=>{api<{id:string;name:string}[]>('/reports/kitchens').then(setKitchens).catch(()=>setError('Daftar dapur gagal dimuat. Silakan muat ulang halaman.'))},[]);
  const valid=Boolean(from&&to&&from<=to);const lastDay=valid?new Date(Number(to.slice(0,4)),Number(to.slice(5,7)),0).getDate():1;
  const query=`from=${from}-01&to=${to}-${lastDay}${kitchenId?`&kitchenId=${encodeURIComponent(kitchenId)}`:''}`;
  useEffect(()=>{let current=true;setLoadedQuery('');setError('');if(!valid){setLoading(false);return}setLoading(true);api<Row[]>(`/reports/sales?${query}`).then(data=>{if(current){setRows(data);setLoadedQuery(query)}}).catch(reason=>{if(current)setError(reason.message)}).finally(()=>{if(current)setLoading(false)});return()=>{current=false}},[query,valid]);
  const ready=valid&&!loading&&loadedQuery===query&&!error;
  const get=async(type:'pdf'|'xls',orientation?:'portrait'|'landscape')=>{if(!ready||exporting)return;if(type==='pdf'&&!orientation){setPdfChoice(true);return}setPdfChoice(false);setExporting(true);try{await download(`/reports/sales.${type}?${query}${type==='pdf'?`&orientation=${orientation}`:''}`,`laporan-penjualan-${from}-${to}${type==='pdf'?`-${orientation}`:''}.${type}`)}catch(reason){setError((reason as Error).message)}finally{setExporting(false)}};
  const period=valid?(from===to?monthLabel(from):`${monthLabel(from)} – ${monthLabel(to)}`):'';
  const totalSales=rows.reduce((sum,row)=>sum+Number(row.total),0);
  const orderCount=new Set(rows.map(row=>row.order_no)).size;

  return <div className="sales-report">
    {pdfChoice&&<PdfOrientationDialog onClose={()=>setPdfChoice(false)} onConfirm={orientation=>void get('pdf',orientation)}/>}
    <section className="panel sales-report-toolbar" aria-label="Filter dan unduh laporan">
      <div className="sales-report-filters">
        <label>Dari Bulan<input type="month" value={from} onChange={event=>setFrom(event.target.value)}/></label>
        <label>Sampai Bulan<input type="month" value={to} min={from} onChange={event=>setTo(event.target.value)}/></label>
        <label>Dapur
          <select value={kitchenId} onChange={event=>setKitchenId(event.target.value)}>
            <option value="">Semua Dapur</option>
            {kitchens.map(kitchen=><option value={kitchen.id} key={kitchen.id}>{kitchen.name}</option>)}
          </select>
        </label>
      </div>
      <div className="sales-report-actions">
        <button type="button" disabled={!ready||exporting} onClick={()=>void get('pdf')}>Unduh PDF</button>
        <button type="button" className="primary" disabled={!ready||exporting} onClick={()=>void get('xls')}>Unduh Excel</button>
      </div>
    </section>
    <section className="panel sales-report-results" aria-labelledby="sales-report-title" aria-busy={valid&&loading}>
      <header className="sales-report-heading">
        <div>
          <h1 id="sales-report-title">Laporan Keuangan</h1>
          {period&&<p>{period}</p>}
        </div>
        {ready&&<dl className="sales-report-summary">
          <div><dt>Total Penjualan</dt><dd>Rp {number(totalSales)}</dd></div>
          <div><dt>Pesanan</dt><dd>{number(orderCount)}</dd></div>
        </dl>}
      </header>
      {!valid&&<p className="sales-report-message" role="alert">Periksa bulan awal dan akhir.</p>}
      {error&&<p className="form-error" role="alert">{error}</p>}
      {valid&&loading&&<p className="sales-report-message" role="status">Memuat laporan…</p>}
      {ready&&(rows.length
        ? <div className="sales-report-table" role="region" aria-label="Tabel penjualan" tabIndex={0}><ReportTable rows={rows}/></div>
        : <p className="sales-report-message" role="status">Tidak ada transaksi pada periode ini.</p>)}
    </section>
  </div>;
}
