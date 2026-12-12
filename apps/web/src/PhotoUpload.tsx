import {useRef} from 'react';
import {Trash2,Upload} from 'lucide-react';
import {productImageAccept} from './product-images';
import {ProductImage} from './ProductImage';
import './photo-upload.css';

type Props={value:string;busy:boolean;disabled?:boolean;centered?:boolean;compact?:boolean;onSelect:(file:File)=>void;onClear:()=>void};

export function PhotoUpload({value,busy,disabled=false,centered=false,compact=false,onSelect,onClear}:Props){
  const input=useRef<HTMLInputElement>(null);
  const unavailable=disabled||busy;
  return <div className={centered?'photo-upload photo-upload-centered':'photo-upload'} aria-busy={busy}>
    {value&&!compact&&<div className="photo-upload-preview"><ProductImage src={value} alt="Pratinjau foto produk"/></div>}
    <div className="photo-upload-content">
      {!compact&&<strong>Foto produk</strong>}
      <div className="photo-upload-actions">
        <button type="button" className="photo-upload-pick" disabled={unavailable} onClick={()=>input.current?.click()}>{!compact&&<Upload size={16} aria-hidden="true"/>}{busy?'Memproses…':value?(compact?'Ubah foto':'Ganti foto'):'Pilih foto'}</button>
        {value&&<button type="button" className="photo-upload-remove" aria-label={compact?'Hapus foto':undefined} disabled={unavailable} onClick={onClear}>{compact?<Trash2 size={15} aria-hidden="true"/>:'Hapus foto'}</button>}
      </div>
      {!compact&&<small role="status">{busy?'Mengubah foto ke WebP…':'PNG, JPG, WebP atau HEIC · maks. 8 MB'}</small>}
    </div>
    <input ref={input} type="file" accept={productImageAccept} hidden aria-label="Pilih foto produk" disabled={unavailable} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)onSelect(file)}}/>
  </div>
}
