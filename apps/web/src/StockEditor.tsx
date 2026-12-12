import {useEffect,useRef,useState,type FormEvent,type KeyboardEvent} from 'react';
import {api} from './api';
import {PhotoUpload} from './PhotoUpload';
import {cropSquareImage,uploadProductImage} from './product-images';
import './account-settings.css';

type Batch={id:string;source:'COOPERATIVE'|'VENDOR';vendor:string|null;quantityAvailable:string|number;quantityReserved:string|number;receivedAt:string};
type Stock={name:string;image:string|null;revision:number;priceUnit:string;salePrice:string|number;batches:Batch[]};
const batchDate=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric'});
const editableNumber=(value:string|number)=>String(value).replace(/(\.\d*?[1-9])0+$|\.0+$/,'$1');
export function StockEditor({product,onClose,onSaved}:{product:{id:string;name:string;priceUnit:string};onClose:()=>void;onSaved:(action?:'deleted')=>Promise<unknown>}){
  const[data,setData]=useState<Stock|null>(null);const[price,setPrice]=useState('');const[name,setName]=useState('');const[image,setImage]=useState('');const[imageChanged,setImageChanged]=useState(false);const[imageBusy,setImageBusy]=useState(false);const[deleting,setDeleting]=useState(false);const[quantities,setQuantities]=useState<Record<string,string>>({});const[note,setNote]=useState('');const[error,setError]=useState('');const[busy,setBusy]=useState<'loading'|'saving'|'deleting'|null>('loading');
  const dialog=useRef<HTMLElement>(null);const alive=useRef(true);
  useEffect(()=>{if(error){const alert=dialog.current?.querySelector<HTMLElement>('[role="alert"]');alert?.focus({preventScroll:true});alert?.scrollIntoView({block:'nearest'});}},[error]);
  const load=async()=>{
    setBusy('loading');
    setError('');
    try{
      const result=await api<Stock>(`/admin-products/${product.id}/stock`);
      if(!alive.current)return;
      setData(result);
      setName(result.name);
      setImage(result.image||'');
      setImageChanged(false);
      setDeleting(false);
      setPrice(editableNumber(result.salePrice));
      setQuantities(Object.fromEntries(result.batches.map(row=>[row.id,editableNumber(row.quantityAvailable)])));
    }catch(reason){
      if(alive.current)setError((reason as Error).message);
    }finally{
      if(alive.current)setBusy(null);
    }
  };
  useEffect(()=>{alive.current=true;void load();const previous=document.activeElement as HTMLElement|null;const overflow=document.body.style.overflow;document.body.style.overflow='hidden';dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();return()=>{alive.current=false;document.body.style.overflow=overflow;previous?.focus()}},[]);
  const save=async(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();if(busy||imageBusy||deleting||!data)return;setBusy('saving');setError('');try{await api(`/admin-products/${product.id}/stock`,{method:'PATCH',body:JSON.stringify({salePrice:price,expectedSalePrice:data.salePrice,expectedRevision:data.revision,...(name.trim()!==data.name?{name:name.trim()}:{}),...(imageChanged?{image:image||null}:{}),adjustments:data.batches.filter(row=>Number(quantities[row.id])!==Number(row.quantityAvailable)).map(row=>({batchId:row.id,quantity:quantities[row.id],expectedQuantity:row.quantityAvailable})),...(note.trim()?{note:note.trim()}:{})})});await onSaved();onClose()}catch(reason){if(alive.current)setError((reason as Error).message)}finally{if(alive.current)setBusy(null)}};
  const selectPhoto=async(file:File)=>{if(busy||imageBusy)return;setImageBusy(true);setError('');try{const next=await cropSquareImage(await uploadProductImage(file));if(alive.current){setImage(next);setImageChanged(true)}}catch(reason){if(alive.current)setError((reason as Error).message)}finally{if(alive.current)setImageBusy(false)}};
  const remove=async()=>{if(busy||imageBusy||!data||!deleting)return;setBusy('deleting');setError('');try{await api(`/admin-products/${product.id}`,{method:'DELETE',body:JSON.stringify({expectedRevision:data.revision,confirmation:data.name})});await onSaved('deleted');onClose()}catch(reason){if(alive.current)setError((reason as Error).message)}finally{if(alive.current)setBusy(null)}};
  const locked=busy==='saving'||busy==='deleting'||imageBusy;
  const handleDialogKey=(event:KeyboardEvent<HTMLElement>)=>{
    if(event.key==='Escape'&&!locked){
      event.preventDefault();
      onClose();
    }
    if(event.key!=='Tab')return;
    const controls=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button,input,textarea,summary'))
      .filter(control=>!control.matches(':disabled')&&control.getClientRects().length>0);
    const first=controls[0],last=controls[controls.length-1];
    if(event.shiftKey&&document.activeElement===first){
      event.preventDefault();
      last?.focus();
    }else if(!event.shiftKey&&document.activeElement===last){
      event.preventDefault();
      first?.focus();
    }
  };

  return (
    <div className="account-editor-backdrop">
      <section ref={dialog} className="account-editor stock-editor" role="dialog" aria-modal="true" aria-labelledby="stock-edit-title" onKeyDown={handleDialogKey}>
        <header>
          <h2 id="stock-edit-title">Edit produk & stok</h2>
          <button type="button" disabled={locked} onClick={onClose}>Tutup</button>
        </header>
        <form onSubmit={save}>
          <div className="stock-editor-scroll">
            <fieldset className="account-editor-fields" disabled={!!busy||imageBusy}>
              {error&&<div className="account-error" role="alert" tabIndex={-1}>{error}</div>}
              {busy==='loading'?<p className="stock-editor-status" role="status">Memuat stok…</p>:data&&<>
                <section className="account-section stock-product-details" aria-label="Produk">
                  <input className="stock-product-name" aria-label="Nama produk" name="productName" minLength={2} maxLength={120} required value={name} onChange={event=>setName(event.target.value)}/>
                  <div className="stock-price-row">
                    <div className="stock-price-input">
                      <span aria-hidden="true">Rp</span>
                      <input aria-label={`Harga jual dalam rupiah per ${data.priceUnit}`} name="salePrice" type="number" inputMode="decimal" min="0" max="999999999999.99" step="0.01" required value={price} onChange={event=>setPrice(event.target.value)}/>
                    </div>
                    <span className="stock-price-unit" aria-hidden="true">/ {data.priceUnit}</span>
                  </div>
                  <PhotoUpload compact value={image} busy={imageBusy} disabled={!!busy} onSelect={file=>void selectPhoto(file)} onClear={()=>{setImage('');setImageChanged(true)}}/>
                </section>
                <section className="account-section stock-available-section" aria-labelledby="stock-available-title">
                  <h3 id="stock-available-title">Stok tersedia saat ini <span>({data.priceUnit})</span></h3>
                  {data.batches.length===0?<p className="account-hint">Belum ada stok tercatat.</p>:
                    <div className="stock-edit-batches">{data.batches.map((batch,index)=>{
                      const source=batch.source==='COOPERATIVE'?'Koperasi':batch.vendor||'Vendor';
                      const received=batchDate.format(new Date(batch.receivedAt));
                      const reserved=Number(batch.quantityReserved);
                      return (
                        <div className="stock-edit-batch" key={batch.id}>
                          <div>
                            <time dateTime={batch.receivedAt}>{received}</time>
                            <small>{source}{reserved>0&&` · Dipesan ${reserved.toLocaleString('id-ID')}`}</small>
                          </div>
                          <input aria-label={`Stok tersedia (${data.priceUnit}), ${source}, ${received}, batch ${index+1}`} name={`quantity-${batch.id}`} type="number" inputMode="decimal" min="0" max="99999999999.999" step="0.001" required value={quantities[batch.id]??''} onChange={event=>setQuantities(current=>({...current,[batch.id]:event.target.value}))}/>
                        </div>
                      );
                    })}</div>}
                </section>
                <div className="stock-editor-options">
                  <details className="account-section stock-editor-note">
                    <summary>Tambahkan catatan pada produk ini</summary>
                    <textarea aria-label="Catatan perubahan" name="note" rows={2} maxLength={200} minLength={3} value={note} onChange={event=>setNote(event.target.value)} onInvalid={event=>{
                      const details=event.currentTarget.closest('details');
                      if(details)details.open=true;
                    }}/>
                  </details>
                  {!deleting&&<button type="button" className="stock-delete-button" onClick={()=>{setDeleting(true);setError('')}}>Hapus produk ini</button>}
                  {deleting&&<div className="stock-delete-confirm" role="group" aria-labelledby="stock-delete-title">
                    <h3 id="stock-delete-title">Hapus {data.name}?</h3>
                    <p>Stok tersedia ikut dihapus. Riwayat pesanan tetap tersimpan.</p>
                    <div>
                      <button type="button" onClick={()=>setDeleting(false)}>Batal</button>
                      <button type="button" className="stock-delete-button stock-delete-final" disabled={!!busy} onClick={()=>void remove()}>{busy==='deleting'?'Menghapus…':'Ya, hapus produk'}</button>
                    </div>
                  </div>}
                </div>
              </>}
            </fieldset>
          </div>
          <footer>
            {error&&<button type="button" disabled={!!busy||imageBusy} onClick={()=>void load()}>Muat ulang</button>}
            <button className="primary" disabled={!!busy||imageBusy||deleting||!data}>{busy==='saving'?'Menyimpan…':'Simpan'}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
