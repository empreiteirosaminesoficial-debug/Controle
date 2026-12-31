import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { FileText, ShieldCheck } from 'lucide-react';

export const ContratoCompartilhadoPage: React.FC<{ token: string }> = ({ token }) => {
  const [data,setData] = useState<any>(null); const [loading,setLoading]=useState(true);
  useEffect(()=>{ let active=true; getDoc(doc(db,'contractShares',token)).then(s=>{if(active && s.exists() && s.data().active && s.data().expiresAt?.toDate?.() > new Date()) setData(s.data());}).catch(()=>{}).finally(()=>{if(active)setLoading(false);}); return ()=>{active=false;};},[token]);
  if(loading) return <main className="min-h-screen grid place-items-center bg-slate-50 text-slate-600">Carregando documento compartilhado...</main>;
  if(!data) return <main className="min-h-screen grid place-items-center bg-slate-50 p-5"><div className="max-w-md rounded-2xl bg-white p-7 text-center shadow"><FileText className="mx-auto h-10 w-10 text-slate-300"/><h1 className="mt-3 text-xl font-black">Link indisponível</h1><p className="mt-2 text-sm text-slate-500">Este compartilhamento expirou, foi revogado ou não existe.</p></div></main>;
  return <main className="min-h-screen bg-slate-50 px-4 py-8"><article className="mx-auto max-w-3xl rounded-2xl bg-white p-6 shadow-sm sm:p-10"><div className="flex items-center gap-2 text-xs font-bold text-emerald-800"><ShieldCheck className="h-4 w-4"/> DOCUMENTO COMPARTILHADO · SOMENTE LEITURA</div><h1 className="mt-4 text-2xl font-black text-slate-900">{data.title}</h1><p className="mt-1 text-sm text-slate-500">{data.companyName} · {data.storeName}</p><p className="mt-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">{data.status === 'signed' ? 'Assinado' : 'Documento compartilhado'}</p><pre className="mt-6 whitespace-pre-wrap text-sm leading-7 text-slate-800">{data.content}</pre><footer className="mt-8 border-t pt-4 text-xs text-slate-400">Link temporário e revogável. Este acesso não permite assinar nem alterar o documento.</footer><button onClick={()=>window.print()} className="mt-4 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white print:hidden">Imprimir / Salvar PDF</button></article></main>;
};
