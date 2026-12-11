import {ProductImage} from './ProductImage';
import { validOrderQuantity } from './order-input';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Package, Plus, Search, ShoppingCart, Trash2, X } from 'lucide-react';
import { api, type User } from './api';
import {BuyerSettings} from './AccountSettings';
import {ProductOrderDialog,adjustProductQuantity} from './ProductOrderDialog';
import {Toast} from './Toast';
import {cartStorageKey, readBuyerCart, saveBuyerCart, type CartQuantities} from './buyer-cart';

type Catalog = { id: string; sku: string; name: string; category: string; image: string | null; orderUnit: string; priceUnit: string; weighingRequired: boolean; estimatedKgPerUnit: number | null; salePrice: number; availableStock: number };
type OrderItem = { id: string; name: string; quantity: number; orderUnit: string; priceUnit: string; unitPrice: number; actualWeightKg: number | null };
type Order = { id: string; orderNo: string; status: string; neededDate: string; kitchen: string; estimatedTotal: number; finalTotal: number | null; currentTotal: number; createdAt: string; items: OrderItem[] };
type SpecialRequest = { id: string; requestNo: string; name: string; quantity: number; unit: string; note: string | null; status: 'PENDING' | 'APPROVED' | 'REJECTED'; orderId: string | null; createdAt: string; kitchen: string };
const money = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
const estimatedOrderUnitPrice = (product: Catalog) => Number(product.salePrice) * (product.weighingRequired ? Number(product.estimatedKgPerUnit) : 1);
const statusLabel: Record<string, string> = { SUBMITTED: 'Pesanan masuk', PREPARING: 'Sedang disiapkan', SHIPPED: 'Dalam pengiriman', AWAITING_KITCHEN: 'Menunggu konfirmasi dapur', COMPLETED: 'Selesai', CANCELLED: 'Dibatalkan' };

export function BuyerPanel({ page, user, go, onLogout }: { page: string; user: User; go: (page: string) => void; onLogout: () => void }) {
  // A different account/kitchen must never inherit the previous account's draft.
  return <BuyerPanelContent key={cartStorageKey(user)} page={page} user={user} go={go} onLogout={onLogout}/>;
}

function BuyerPanelContent({ page, user, go, onLogout }: { page: string; user: User; go: (page: string) => void; onLogout: () => void }) {
  const [catalog, setCatalog] = useState<Catalog[]>([]); const [orders, setOrders] = useState<Order[]>([]); const [requests, setRequests] = useState<SpecialRequest[]>([]); const [quantities, setQuantities] = useState<CartQuantities>(() => readBuyerCart(user)); const [search, setSearch] = useState(''); const [category, setCategory] = useState('Semua'); const [cartOpen, setCartOpen] = useState(false); const [requestOpen, setRequestOpen] = useState(false); const [selectedProduct, setSelectedProduct] = useState<Catalog | null>(null); const [draftQuantity, setDraftQuantity] = useState('1'); const [history, setHistory] = useState(false);
  const storageWarning = 'Keranjang hanya tersimpan sementara karena penyimpanan perangkat tidak tersedia. Jangan tutup halaman sebelum memesan.';
  const [checkingOut,setCheckingOut]=useState(false);
  const [cartError,setCartError]=useState('');
  const [notice,setNotice]=useState<{id:number;message:string;durationMs:number}|null>(null);
  const noticeId=useRef(0);
  const dismissNotice=useCallback(()=>setNotice(null),[]);
  const notify=(message:string,durationMs=3800)=>setNotice({id:++noticeId.current,message,durationMs});
  const toast=notice&&<Toast key={notice.id} message={notice.message} durationMs={notice.durationMs} compact onDismiss={dismissNotice}/>;
  const checkoutPending=useRef(false);
  const updateQuantities = (next: CartQuantities) => {
    // Save during the action, not on unload (which mobile browsers may never fire).
    const saved = saveBuyerCart(user, next);
    setQuantities(next);
    return saved;
  };
  const removeFromCart = (id: string) => {
    if(checkoutPending.current)return;
    const next = {...quantities}; delete next[id];
    setCartError(updateQuantities(next)?'':storageWarning);
  };
  const load = () => Promise.all([api<Catalog[]>('/catalog').then(setCatalog), api<Order[]>('/orders').then(setOrders), api<SpecialRequest[]>('/special-requests').then(setRequests)]); useEffect(() => { load() }, []);
  const cartItems = catalog.filter(product => (quantities[product.id] || 0) > 0);
  const cartCount = cartItems.length;
  const cartTotal = cartItems.reduce((sum, product) => sum + quantities[product.id] * estimatedOrderUnitPrice(product), 0);
  const checkout = async () => {
    if (checkoutPending.current || !cartItems.length) return;
    const items = cartItems.map(product => ({ adminProductId: product.id, quantity: quantities[product.id] }));
    checkoutPending.current = true;
    setCheckingOut(true);
    setCartError('');
    try {
      await api('/orders', {
        method: 'POST',
        body: JSON.stringify({ neededDate: new Date(Date.now()+86400000).toISOString().slice(0,10), idempotencyKey: crypto.randomUUID(), items }),
      });
      const saved = updateQuantities({});
      setCartOpen(false);
      notify(saved ? 'Pesanan berhasil dikirim ke admin koperasi.' : 'Pesanan berhasil dikirim, tetapi keranjang tersimpan gagal dibersihkan. Periksa riwayat pesanan sebelum memesan lagi.', saved ? 3800 : 9000);
      void load().catch(() => {});
    } catch (reason) {
      setCartError((reason as Error).message);
    } finally {
      checkoutPending.current = false;
      setCheckingOut(false);
    }
  };
  const confirm = async (ids: string[]) => {
    try {
      for (const id of ids) await api(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'COMPLETED' }) });
      notify('Penerimaan barang berhasil dikonfirmasi.');
    } catch (reason) {
      notify((reason as Error).message, 7000);
    } finally {
      void load().catch(() => {});
    }
  };
  const requestItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await api('/special-requests', { method: 'POST', body: JSON.stringify({ name: data.get('name'), quantity: data.get('quantity'), unit: data.get('unit'), note: data.get('note') }) });
      form.reset();
      setRequestOpen(false);
      notify('Permintaan barang dikirim untuk persetujuan admin.');
      void load().catch(() => {});
    } catch (reason) {
      notify((reason as Error).message, 7000);
    }
  };
  if (page === 'dashboard') return <>{toast}<BuyerDashboard user={user} catalog={catalog} orders={orders} requests={requests} go={go} confirm={confirm} /></>;
  if (page === 'orders') return <>{toast}<BuyerOrders orders={orders} history={history} setHistory={setHistory} confirm={confirm} go={go} /></>;
  if (page === 'request') return <>{toast}<PageHeading title="Pesan barang" /><section className="panel buyer-request-page"><div className="panel-heading"><h2>Barang di luar katalog</h2></div><BuyerRequestForm onSubmit={requestItem} /></section></>;
  if (page === 'profile') return <>{toast}<BuyerSettings user={user} onLogout={onLogout} /></>;
  const categories = ['Semua', ...Array.from(new Set(catalog.map(product => product.category))).sort((a, b) => a.localeCompare(b, 'id'))];
  const visible = catalog.filter(product => (category === 'Semua' || product.category === category) && `${product.name} ${product.category}`.toLowerCase().includes(search.toLowerCase()));
  const openProduct = (product: Catalog) => { setSelectedProduct(product); setDraftQuantity(String(quantities[product.id] || 1)) };
  const addToCart = () => {
    if (!selectedProduct || !validOrderQuantity(draftQuantity, selectedProduct.weighingRequired)) return;
    const saved = updateQuantities({ ...quantities, [selectedProduct.id]: Number(draftQuantity) });
    setSelectedProduct(null);
    notify(saved ? `${selectedProduct.name} ditambahkan ke keranjang.` : storageWarning, saved ? 3800 : 9000);
  };
  return <>
    {toast}
    <PageHeading title="Kebutuhan dapur" className="catalog-heading"/>
    <section className="panel catalog-panel">
      <div className="catalog-toolbar"><label className="catalog-search"><Search size={18}/><input aria-label="Cari produk atau kategori" type="search" placeholder="Cari produk atau kategori" value={search} onChange={event=>setSearch(event.target.value)}/></label><span><b>{visible.length}</b> produk tersedia</span></div>
      <div className="category-filter" role="group" aria-label="Filter kategori">{categories.map(item=><button key={item} type="button" aria-pressed={category===item} className={category===item?'active':''} onClick={()=>setCategory(item)}>{item}</button>)}</div>
      {visible.length?<div className="product-grid">{visible.map(product=><BuyerCatalogProduct key={product.id} product={product} onSelect={()=>openProduct(product)}/>)}</div>:<EmptyState title={search||category!=='Semua'?'Produk tidak ditemukan':'Belum ada produk tersedia'} detail={search||category!=='Semua'?'Coba ubah pencarian atau kategori.':'Katalog akan terisi setelah admin koperasi menambahkan stok.'}/>}
    </section>
    <div className="catalog-floating-actions" role="group" aria-label="Aksi katalog">
      <button className="catalog-fab request-fab" aria-label="Pesan barang di luar katalog" title="Pesan barang di luar katalog" onClick={()=>setRequestOpen(true)}><Plus size={20}/></button>
      <button className="cart-fab catalog-fab" aria-label={`Buka keranjang, ${cartCount} produk`} title="Buka keranjang" onClick={()=>{setCartError('');setCartOpen(true);}}><ShoppingCart size={20}/><span>{cartCount}</span></button>
    </div>
    {selectedProduct&&<ProductOrderDialog product={selectedProduct} quantity={draftQuantity} onQuantityChange={setDraftQuantity} onAdd={addToCart} onClose={()=>setSelectedProduct(null)}/>}
    {cartOpen&&<Modal title="Keranjang" className={cartCount?'buyer-cart-dialog buyer-cart-dialog-filled':'buyer-cart-dialog'}
      close={()=>{if(!checkoutPending.current)setCartOpen(false);}}>
      {cartError&&<p className="buyer-cart-error" role="alert">{cartError}</p>}
      {cartCount ? <div className="buyer-cart-layout">
        <section className="buyer-cart-products" aria-label="Produk dalam keranjang">
          <div className="buyer-cart-columns" aria-hidden="true"><span>Produk</span><span>Jumlah</span><span>Subtotal</span></div>
          <ul className="buyer-cart-items">
            {cartItems.map(product=>{
              const quantity=quantities[product.id];
              const stepQuantity=(delta:-1|1)=>{
                if(checkoutPending.current)return;
                const next=Number(adjustProductQuantity(String(quantity),delta,product.weighingRequired));
                setCartError(updateQuantities({...quantities,[product.id]:next})?'':storageWarning);
              };
              return <li key={product.id}>
                <div className="buyer-cart-product">
                  <ProductImage className={product.image?'':'buyer-cart-image-placeholder'} src={product.image??undefined} alt="" loading="lazy"/>
                  <div>
                    <strong>{product.name}</strong>
                    <small>{money(Number(product.salePrice))} / {product.priceUnit}</small>
                  </div>
                </div>
                <button type="button" className="buyer-cart-remove" aria-label={`Hapus ${product.name} dari keranjang`} disabled={checkingOut} onClick={()=>removeFromCart(product.id)}>
                  <Trash2 size={16} aria-hidden="true"/>
                </button>
                <div className="buyer-cart-quantity" role="group" aria-label={`Jumlah ${product.name} dalam ${product.orderUnit}`}>
                  <button type="button" aria-label={`Kurangi jumlah ${product.name}`} disabled={checkingOut||quantity<=(product.weighingRequired?1:0.001)} onClick={()=>stepQuantity(-1)}>−</button>
                  <b>{quantity.toLocaleString('id-ID')}</b>
                  <button type="button" aria-label={`Tambah jumlah ${product.name}`} disabled={checkingOut||quantity>=1_000_000} onClick={()=>stepQuantity(1)}>+</button>
                </div>
                <strong className="buyer-cart-subtotal">{money(quantity*estimatedOrderUnitPrice(product))}</strong>
              </li>;
            })}
          </ul>
        </section>
        <section className="buyer-cart-summary" aria-label="Ringkasan pesanan" aria-busy={checkingOut}>
          <div className="buyer-dialog-total"><span>Total sementara</span><strong>{money(cartTotal)}</strong></div>
          <div className="buyer-cart-actions">
            <button type="button" className="buyer-cart-continue" disabled={checkingOut} onClick={()=>setCartOpen(false)}>Lanjut belanja</button>
            <button type="button" className="primary buyer-dialog-action" disabled={checkingOut} onClick={()=>void checkout()}>
              {checkingOut?'Memproses…':'Proses pesanan'}
            </button>
          </div>
        </section>
      </div> : <div className="buyer-cart-empty">
        <p>Keranjang masih kosong</p>
        <button type="button" className="primary buyer-dialog-action" onClick={()=>setCartOpen(false)}>Lanjut belanja</button>
      </div>}
    </Modal>}
    {requestOpen&&<Modal title="Pesan barang di luar katalog" close={()=>setRequestOpen(false)}><BuyerRequestForm onSubmit={requestItem} onCancel={()=>setRequestOpen(false)}/></Modal>}
  </>;
}

export function BuyerCatalogProduct({product,onSelect}:{product:Catalog;onSelect:()=>void}) {
  return <article className="product-card catalog-product" role="button" tabIndex={0} aria-label={`Pesan ${product.name}`} onClick={onSelect} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect();}}}>
    <div className="product-image"><ProductImage src={product.image||'/assets/logo/logo.webp'} alt={product.name} loading="lazy"/></div>
    <div><small>{product.category}</small><h2>{product.name}</h2><p>{money(Number(product.salePrice))} / {product.priceUnit}</p></div>
  </article>;
}

function BuyerRequestForm({ onSubmit, onCancel }: { onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel?: () => void }) { return <form className="request-form" onSubmit={onSubmit}><label>Nama barang *<input name="name" required placeholder="Contoh: Daging ayam fillet" /></label><div className="form-row"><label>Jumlah *<input name="quantity" type="number" min="0.001" step="0.001" required /></label><label>Satuan *<input name="unit" required placeholder="Kilogram" /></label></div><label>Catatan<textarea name="note" rows={3} placeholder="Merek, kualitas, atau kebutuhan khusus" /></label><div className="modal-actions">{onCancel && <button type="button" onClick={onCancel}>Batal</button>}<button className="primary">Kirim permintaan</button></div></form> }

function BuyerDashboard({ user, catalog, orders, requests, go, confirm }: {
  user: User;
  catalog: Catalog[];
  orders: Order[];
  requests: SpecialRequest[];
  go: (page: string) => void;
  confirm: (ids: string[]) => Promise<void>;
}) {
  const activeOrders = orders.filter(order => !['COMPLETED', 'CANCELLED'].includes(order.status));
  const awaitingConfirmation = activeOrders.filter(order => order.status === 'AWAITING_KITCHEN');
  const pendingRequests = requests.filter(request => request.status === 'PENDING');
  return <div className="buyer-dashboard-home">
    <PageHeading title={user.organization || user.name} action={<button className="primary" onClick={() => go('catalog')}>Buka katalog</button>} />
    <section className="buyer-metrics">
      <Metric label="Pesanan aktif" value={activeOrders.length} />
      <Metric label="Konfirmasi dapur" value={awaitingConfirmation.length} />
      <Metric label="Produk tersedia" value={catalog.length} />
    </section>
    <div className="dashboard-content-sheet">
      <div className="buyer-dashboard-grid">
        <section className="panel activity-panel">
          <div className="panel-heading"><h2>Aktivitas pesanan</h2><button className="text-action" onClick={() => go('orders')}>Lihat semua</button></div>
          <BuyerOrderGroups orders={activeOrders.slice(0, 5)} confirm={confirm} compact
            emptyTitle="Belum ada pesanan aktif"
            emptyAction={<button className="primary activity-empty-action" onClick={() => go('catalog')}>Mulai pengadaan</button>} />
        </section>
      </div>
      <section className="panel requests-panel">
        <div className="panel-heading"><h2>Permintaan barang</h2></div>
        {pendingRequests.length ? pendingRequests.map(request => <div className="request-row" key={request.id}>
          <span><strong>{request.name}</strong><small>{request.quantity} {request.unit}</small></span>
          <span>Menunggu persetujuan</span>
        </div>) : <EmptyState title="Tidak ada permintaan menunggu" showIcon={false} />}
      </section>
    </div>
  </div>;
}

function BuyerOrders({ orders, history, setHistory, confirm, go }: {
  orders: Order[];
  history: boolean;
  setHistory: (value: boolean) => void;
  confirm: (ids: string[]) => Promise<void>;
  go: (page: string) => void;
}) {
  const visible = orders.filter(order => history ? order.status === 'COMPLETED' : !['COMPLETED', 'CANCELLED'].includes(order.status));
  return <>
    <PageHeading title="Pesanan saya" className="orders-heading" />
    <section className="panel orders-page">
      <div className="segmented">
        <button className={!history ? 'active' : ''} onClick={() => setHistory(false)}>Pesanan aktif</button>
        <button className={history ? 'active' : ''} onClick={() => setHistory(true)}>Riwayat selesai</button>
      </div>
      <BuyerOrderGroups orders={visible} confirm={confirm}
        emptyTitle={history ? 'Belum ada riwayat pesanan' : 'Belum ada pesanan aktif'}
        emptyAction={!history ? <button className="primary empty-order-action" onClick={() => go('catalog')}>Buat pesanan baru</button> : undefined} />
    </section>
  </>;
}

export function BuyerOrderGroups({ orders, confirm, compact = false, emptyTitle = 'Tidak ada pesanan aktif', emptyAction }: { orders: Order[]; confirm: (ids: string[]) => Promise<void>; compact?: boolean; emptyTitle?: string; emptyAction?: React.ReactNode }) {
  if (!orders.length) return <EmptyState title={emptyTitle} action={emptyAction} showIcon={false} />;
  return <div className={compact ? 'buyer-order-list compact' : 'buyer-order-list'}>{orders.map(order => <article className="buyer-order-card" key={order.id} aria-label={`Pesanan ${order.orderNo}`}>
    <header>
      <div className="buyer-order-meta">
        <time dateTime={order.neededDate}>{new Date(order.neededDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</time>
        <strong className="buyer-order-number">{order.orderNo}</strong>
      </div>
      <div className="order-states"><span className="order-state">{statusLabel[order.status] || order.status}</span></div>
    </header>
    <div className="buyer-order-lines">{order.items.map(item => <div key={item.id}><span><strong>{item.name}</strong></span><b>{item.quantity} {item.orderUnit}{item.actualWeightKg != null ? ` · ${item.actualWeightKg} kg` : ''}</b></div>)}</div>
    <footer><span>{order.items.length} item · {money(Number(order.currentTotal ?? order.finalTotal ?? order.estimatedTotal))}</span>{order.status === 'AWAITING_KITCHEN' && <button className="primary" onClick={() => confirm([order.id])}>Konfirmasi diterima</button>}</footer>
  </article>)}</div>;
}

function Metric({ label, value }: { label: string; value: number }) { return <article className="buyer-metric"><div><span>{label}</span></div><strong>{value}</strong></article> }
function PageHeading({ title, action, className = '' }: { title: string; action?: React.ReactNode; className?: string }) { return <div className={`page-heading ${className}`.trim()}><h1>{title}</h1>{action}</div> }
function EmptyState({ title, detail, action, showIcon = true }: { title: string; detail?: string; action?: React.ReactNode; showIcon?: boolean }) {
  return <div className="empty-state">
    {showIcon && <Package size={24} />}
    <strong>{title}</strong>
    {detail && <span>{detail}</span>}
    {action}
  </div>;
}
function Modal({ title, close, children, className = '' }: { title: string; close: () => void; children: React.ReactNode; className?: string }) {
  const dialogRef=useRef<HTMLElement>(null);
  useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    dialogRef.current?.querySelector('button')?.focus();
    return()=>{
      document.body.style.overflow=overflow;
      if(previous?.isConnected)previous.focus();
    };
  },[]);

  return <div className="modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)close();}}>
    <section ref={dialogRef} className={`modal-card ${className}`.trim()} role="dialog" aria-modal="true" aria-label={title} onKeyDown={event=>{
      if(event.key==='Escape'){
        event.preventDefault();
        close();
      }
      if(event.key==='Tab'){
        const controls=event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled)');
        const first=controls[0],last=controls[controls.length-1];
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
      }
    }}>
      <header>
        <h2>{title}</h2>
        <button type="button" aria-label="Tutup" onClick={close}><X size={18}/></button>
      </header>
      <div>{children}</div>
    </section>
  </div>;
}
