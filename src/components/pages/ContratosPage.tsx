import React, { useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, doc, getDoc, getDocs, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch, where } from 'firebase/firestore';
import { CheckCircle2, Copy, FileSignature, FileText, Link2, Loader2, Plus, ShieldCheck, XCircle } from 'lucide-react';
import { auth, db } from '../../lib/firebase';
import type { StoreProfile, UserProfile } from '../../types';

type ContractRecord = {
  id: string; title: string; content: string; storeId: string; storeName: string;
  recipientEmail: string; recipientEmails?: string[]; signers?: Array<{email:string; role:string; required:boolean}>; recipientName: string; createdByUid: string; createdAt?: any;
  dueAt?: string; status: 'pending' | 'signed' | 'cancelled'; requiredLevel: 1 | 3;
  signedAt?: any; signedByUid?: string;
};
type SignatureRecord = { uid: string; email: string; displayName: string; role?: string; signatureDataUrl: string; consentText: string; signedAt?: any };
const allRequiredSignersSigned = (contract: ContractRecord, signed: SignatureRecord[]) => {
  const participants = contract.signers?.length ? contract.signers.filter(s => s.required !== false) : (contract.recipientEmail ? [{email:contract.recipientEmail,role:'Contratante',required:true}] : []);
  return participants.length > 0 && participants.every(p => signed.some(s => s.email.toLowerCase() === p.email.toLowerCase()));
};

interface Props { user: UserProfile; stores: StoreProfile[]; }

export const ContratosPage: React.FC<Props> = ({ user, stores }) => {
  const isAdmin = user.role === 'admin';
  const [contracts, setContracts] = useState<ContractRecord[]>([]);
  const [signatures, setSignatures] = useState<Record<string, SignatureRecord[]>>({});
  const [signers, setSigners] = useState<Array<{email:string;role:string;required:boolean}>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<ContractRecord | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [storeId, setStoreId] = useState(stores[0]?.id || '');
  const [recipientEmail, setRecipientEmail] = useState(stores[0]?.ownerEmail || stores[0]?.email || '');
  const [dueAt, setDueAt] = useState('');
  const [requiredLevel, setRequiredLevel] = useState<1 | 3>(3);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [shareLinks, setShareLinks] = useState<Record<string, string>>({});
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  const selectedStore = stores.find(s => s.id === storeId);
  useEffect(() => { setRecipientEmail(selectedStore?.ownerEmail || selectedStore?.email || ''); }, [selectedStore?.id]);
  const selectedSigners = selected?.signers?.length ? selected.signers : (selected?.recipientEmail ? [{email:selected.recipientEmail, role:'Contratante', required:true}] : []);
  const currentSigner = selectedSigners.find(s => s.email.toLowerCase() === user.email.toLowerCase());
  const alreadySigned = !!(selected && (signatures[selected.id] || []).some(s => s.uid === user.id));
  const canSign = !isAdmin && selected?.status === 'pending' && !!currentSigner && !alreadySigned;

  const load = async () => {
    setLoading(true); setError('');
    try {
      const base = collection(db, 'contracts');
      const q = isAdmin
        ? query(base, orderBy('createdAt', 'desc'))
        : user.authorizedStoreIds?.length
          ? query(base, where('storeId', 'in', user.authorizedStoreIds.slice(0, 30)))
          : null;
      if (!q) { setContracts([]); return; }
      const snap = await getDocs(q);
      const rows = snap.docs.map(d => ({ ...d.data(), id: d.id } as ContractRecord));
      setContracts(rows.sort((a,b) => String(b.createdAt?.toDate?.() || '').localeCompare(String(a.createdAt?.toDate?.() || ''))));
      if (isAdmin) {
        const shareSnap = await getDocs(collection(db, 'contractShares'));
        const activeLinks: Record<string, string> = {};
        shareSnap.docs.forEach(item => {
          const share = item.data();
          if (share.active === true && share.expiresAt?.toDate?.() > new Date() && typeof share.contractId === 'string') {
            const url = new URL(window.location.href); url.search = ''; url.hash = ''; url.searchParams.set('contrato', item.id);
            activeLinks[share.contractId] = url.toString();
          }
        });
        setShareLinks(activeLinks);
      }
      const next: Record<string, SignatureRecord[]> = {};
      await Promise.all(rows.map(async row => {
        if (isAdmin) {
          const sigSnap = await getDocs(collection(db, 'contracts', row.id, 'signatures'));
          next[row.id] = sigSnap.docs.map(item => item.data() as SignatureRecord);
        } else {
          const sigSnap = await getDocs(collection(db, 'contracts', row.id, 'signatures'));
          next[row.id] = sigSnap.docs.map(item => item.data() as SignatureRecord);
        }
      }));
      const completedRows = rows.map(row => row.status === 'pending' && allRequiredSignersSigned(row, next[row.id] || []) ? { ...row, status: 'signed' as const } : row);
      if (isAdmin) await Promise.all(completedRows.filter(row => row.status === 'signed' && rows.find(original => original.id === row.id)?.status !== 'signed').map(row => updateDoc(doc(db, 'contracts', row.id), { status: 'signed', signedAt: serverTimestamp() })));
      setContracts(completedRows);
      setSignatures(next);
    } catch (e: any) {
      console.error('[Contratos] Falha ao carregar:', e);
      setError('Não foi possível carregar os contratos. Confira a conexão e as regras de acesso.');
    } finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [user.id, user.email, isAdmin, (user.authorizedStoreIds || []).join(',')]);

  const resetForm = () => { setTitle(''); setContent(''); setDueAt(''); setRequiredLevel(3); setSigners([]); };
  const createContract = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isAdmin || !auth.currentUser || !selectedStore || !title.trim() || !content.trim()) return;
    const normalizedSigners = signers.map(s => ({...s,email:s.email.trim().toLowerCase()})).filter(s => s.email);
    if (recipientEmail.trim() && !normalizedSigners.some(s => s.email === recipientEmail.trim().toLowerCase())) normalizedSigners.unshift({email:recipientEmail.trim().toLowerCase(),role:'Contratante',required:true});
    const uniqueSigners = normalizedSigners.filter((s,i,a)=>a.findIndex(x=>x.email===s.email)===i);
    if (!uniqueSigners.length) { setError('Adicione pelo menos um participante com e-mail válido.'); return; }
    setSaving(true); setError(''); setMessage('');
    try {
      await addDoc(collection(db, 'contracts'), {
        title: title.trim().slice(0, 160), content: content.trim().slice(0, 60000),
        storeId: selectedStore.id, storeName: selectedStore.nomeFantasia,
        recipientEmail: uniqueSigners[0].email, recipientEmails: uniqueSigners.map(s=>s.email), signers: uniqueSigners, recipientName: selectedStore.razaoSocial || selectedStore.nomeFantasia,
        createdByUid: auth.currentUser.uid, createdByEmail: user.email,
        createdAt: serverTimestamp(), dueAt: dueAt || '', status: 'pending',
        requiredLevel, signatureLevelLabel: requiredLevel === 3 ? 'Conta Google + rubrica desenhada' : 'Conta Google',
        companyName: 'Empreiteiro Saminês',
      });
      resetForm(); setMessage('Contrato criado e disponibilizado no perfil do cliente.'); await load();
    } catch (e: any) { setError(e?.message || 'Falha ao criar contrato.'); }
    finally { setSaving(false); }
  };

  const createShareLink = async (contract: ContractRecord) => {
    if (!isAdmin || !auth.currentUser) return;
    setMessage(''); setError('');
    try {
      const previousLink = shareLinks[contract.id];
      if (previousLink) {
        const previousToken = new URL(previousLink).searchParams.get('contrato');
        if (previousToken) await updateDoc(doc(db, 'contractShares', previousToken), { active: false, revokedAt: serverTimestamp() });
      }
      const token = Array.from(crypto.getRandomValues(new Uint8Array(32))).map(v => v.toString(16).padStart(2,'0')).join('');
      const expiresAt = Timestamp.fromDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
      await setDoc(doc(db, 'contractShares', token), {
        active: true, contractId: contract.id, title: contract.title, content: contract.content,
        storeName: contract.storeName, companyName: 'Empreiteiro Saminês',
        status: contract.status, expiresAt, createdAt: serverTimestamp(), createdByUid: auth.currentUser.uid,
      });
      const url = new URL(window.location.href);
      url.search = ''; url.hash = ''; url.searchParams.set('contrato', token);
      setShareLinks(prev => ({ ...prev, [contract.id]: url.toString() }));
      setMessage('Link criado. Ele expira automaticamente em 7 dias; revogue-o quando não precisar mais.');
    } catch (e: any) { setError(e?.message || 'Não foi possível criar o link.'); }
  };

  const revokeShareLink = async (contract: ContractRecord) => {
    const link = shareLinks[contract.id];
    if (!link || !isAdmin) return;
    const token = new URL(link).searchParams.get('contrato');
    if (!token) return;
    try {
      await updateDoc(doc(db, 'contractShares', token), { active: false, revokedAt: serverTimestamp() });
      setShareLinks(prev => { const copy = { ...prev }; delete copy[contract.id]; return copy; });
      setMessage('Link revogado.');
    } catch (e: any) { setError(e?.message || 'Falha ao revogar link.'); }
  };

  const startDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current; if (!canvas) return;
    drawingRef.current = true; canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    const r = canvas.getBoundingClientRect(); ctx.beginPath(); ctx.moveTo(e.clientX-r.left, e.clientY-r.top);
  };
  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current; const ctx = canvas?.getContext('2d'); if (!canvas || !ctx) return;
    const r = canvas.getBoundingClientRect(); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#123c2a';
    ctx.lineTo(e.clientX-r.left, e.clientY-r.top); ctx.stroke();
  };
  const finishDrawing = () => { drawingRef.current = false; };
  const clearSignature = () => { const c=canvasRef.current; c?.getContext('2d')?.clearRect(0,0,c.width,c.height); };

  const signContract = async () => {
    if (!selected || !canSign || !auth.currentUser) return;
    const signatureDataUrl = selected.requiredLevel === 3 ? canvasRef.current?.toDataURL('image/png') : '';
    if (selected.requiredLevel === 3 && (!signatureDataUrl || signatureDataUrl.length < 1500)) {
      setError('Desenhe sua assinatura no campo indicado antes de confirmar.'); return;
    }
    const consentText = 'Li o documento integralmente e concordo expressamente com seu conteúdo. Reconheço que esta assinatura eletrônica foi realizada com minha conta Google autenticada.';
    setSaving(true); setError('');
    try {
      const batch = writeBatch(db);
      const parent = doc(db, 'contracts', selected.id);
      const signature = doc(db, 'contracts', selected.id, 'signatures', auth.currentUser.uid);
      batch.set(signature, { uid: auth.currentUser.uid, email: user.email, displayName: user.name, role: currentSigner?.role || 'Participante', signatureDataUrl, consentText, signedAt: serverTimestamp(), authentication: 'Firebase Google Auth' });
      await batch.commit();
      setSelected(null); setMessage('Sua assinatura foi registrada. O contrato será concluído quando todos os participantes obrigatórios assinarem.'); await load();
    } catch (e: any) { setError(e?.message || 'Não foi possível registrar a assinatura.'); }
    finally { setSaving(false); }
  };

  const cancelContract = async (contract: ContractRecord) => {
    if (!isAdmin || !window.confirm('Cancelar este contrato?')) return;
    try { await updateDoc(doc(db,'contracts',contract.id), { status:'cancelled', cancelledAt:serverTimestamp() }); await load(); }
    catch(e:any){ setError(e?.message || 'Falha ao cancelar.'); }
  };

  const downloadContract = (contract: ContractRecord) => {
    const w = window.open('', '_blank'); if (!w) return;
    const escapeHtml = (value: string) => value.replace(/[&<>\"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c] || c));
    const safe = escapeHtml(contract.content);
    const contractSignatures = signatures[contract.id] || [];
    const signatureBlock = contractSignatures.map(signature => '<section style="margin-top:24px;border-top:1px solid #cbd5e1;padding-top:16px"><h2>Registro de assinatura — '+escapeHtml(signature.role || 'Participante')+'</h2><p>Assinado por '+escapeHtml(signature.displayName)+' ('+escapeHtml(signature.email)+')</p>'+(signature.signatureDataUrl ? '<img alt="Rubrica eletrônica" style="max-width:320px;max-height:90px" src="'+signature.signatureDataUrl+'">' : '')+'<p>'+escapeHtml(signature.consentText)+'</p><p>Data/hora: '+(signature.signedAt?.toDate?.() ? signature.signedAt.toDate().toLocaleString('pt-BR') : 'registrada no servidor')+'</p><p>Autenticação: conta Google vinculada ao Firebase.</p></section>').join('');
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+escapeHtml(contract.title)+'</title><style>body{font:15px Arial;line-height:1.7;max-width:850px;margin:40px auto;padding:0 24px;color:#172033}h1{font-size:24px}pre{white-space:pre-wrap;font:inherit}</style></head><body><h1>'+escapeHtml(contract.title)+'</h1><p><b>Empresa:</b> '+escapeHtml(contract.storeName)+'</p><pre>'+safe+'</pre>'+signatureBlock+'<p>Empreiteiro Saminês · Documento eletrônico</p></body></html>');
    w.document.close(); w.print();
  };

  return <div className="space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-black text-slate-900">Contratos e Assinaturas</h1><p className="mt-1 text-sm text-slate-500">{isAdmin ? 'Crie documentos, envie para assinatura e compartilhe links com validade.' : 'Consulte os documentos liberados para sua empresa e assine quando solicitado.'}</p></div>
      <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900"><ShieldCheck className="h-4 w-4"/> Conta Google autenticada</div>
    </header>
    {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
    {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
    {isAdmin && <form onSubmit={createContract} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4 shadow-sm">
      <h2 className="flex items-center gap-2 font-extrabold text-slate-900"><Plus className="h-5 w-5 text-emerald-700"/> Novo contrato</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-600">Empresa / Cliente<select value={storeId} onChange={e=>setStoreId(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm">{stores.map(s=><option key={s.id} value={s.id}>{s.nomeFantasia}</option>)}</select></label>
        <div className="sm:col-span-2 rounded-xl border border-slate-200 p-3"><div className="mb-2 flex items-center justify-between"><span className="text-xs font-bold text-slate-700">Participantes e funções</span><button type="button" onClick={()=>setSigners(v=>v.length?[...v,{email:'',role:'Testemunha',required:true}]:[{email:recipientEmail,role:'Contratante',required:true},{email:'',role:'Testemunha',required:true}])} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white"><Plus className="h-3.5 w-3.5"/> Adicionar e-mail</button></div>{(signers.length?signers:[{email:recipientEmail,role:'Contratante',required:true}]).map((signer,index)=><div key={index} className="mb-2 grid gap-2 sm:grid-cols-[1fr_180px_auto]"><input type="email" value={signer.email} onChange={e=>setSigners(v=>{const a=v.length?[...v]:[{email:recipientEmail,role:'Contratante',required:true}];a[index]={...a[index],email:e.target.value};return a;})} required className="rounded-lg border border-slate-300 p-2.5 text-sm" placeholder="email@gmail.com"/><select value={signer.role} onChange={e=>setSigners(v=>{const a=v.length?[...v]:[{email:recipientEmail,role:'Contratante',required:true}];a[index]={...a[index],role:e.target.value};return a;})} className="rounded-lg border border-slate-300 p-2.5 text-sm"><option>Contratante</option><option>Contratado</option><option>Testemunha 1</option><option>Testemunha 2</option><option>Representante</option><option>Outra testemunha</option></select><button type="button" disabled={index===0} onClick={()=>setSigners(v=>v.filter((_,i)=>i!==index))} className="rounded-lg border border-rose-200 px-3 text-xs font-bold text-rose-700 disabled:opacity-30">Remover</button></div>)}<p className="text-[11px] text-slate-500">Cada e-mail terá sua própria função e deverá assinar com a respectiva conta Google. Todos os participantes cadastrados são obrigatórios.</p></div>
        <label className="text-xs font-bold text-slate-600">Título<input value={title} onChange={e=>setTitle(e.target.value)} required maxLength={160} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm" placeholder="Ex.: Contrato de prestação de serviços"/></label>
        <label className="text-xs font-bold text-slate-600">Prazo para assinatura<input type="date" value={dueAt} onChange={e=>setDueAt(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"/></label>
        <label className="text-xs font-bold text-slate-600">Nível de assinatura<select value={requiredLevel} onChange={e=>setRequiredLevel(Number(e.target.value) as 1|3)} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"><option value={1}>Nível 1 — Google autenticado</option><option value={3}>Nível 3 — Google + rubrica desenhada</option></select></label>
      </div>
      <label className="block text-xs font-bold text-slate-600">Conteúdo integral do contrato<textarea value={content} onChange={e=>setContent(e.target.value)} required rows={9} maxLength={60000} className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed" placeholder="Digite ou cole o texto integral do contrato..."/></label>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">O texto é congelado no envio. Alterações exigem criar uma nova versão/contrato.</p><button disabled={saving || !stores.length} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving?<Loader2 className="h-4 w-4 animate-spin"/>:<Plus className="h-4 w-4"/>} Liberar para o cliente</button></div>
      <p className="text-[11px] text-slate-500">Nível 2 (documento/selfie com revisão) e Nível 4 (ICP-Brasil) dependem de fluxo de validação/assinatura especializado e não são simulados nesta etapa.</p>
    </form>}
    <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-extrabold text-slate-900">{isAdmin?'Contratos emitidos':'Documentos da minha empresa'}</h2><button onClick={()=>void load()} className="text-xs font-bold text-emerald-800">Atualizar</button></div>
      {loading ? <div className="flex items-center gap-2 rounded-xl bg-white p-5 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin"/> Carregando documentos...</div> : contracts.length===0 ? <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500"><FileText className="mx-auto mb-2 h-8 w-8 text-slate-300"/>Nenhum contrato liberado ainda.</div> : contracts.map(c=><article key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-extrabold text-slate-900">{c.title}</h3><p className="mt-1 text-xs text-slate-500">{c.storeName} · {(c.recipientEmails||[c.recipientEmail]).join(', ')}</p><p className="mt-1 text-xs text-slate-500">Prazo: {c.dueAt ? new Date(c.dueAt+'T12:00:00').toLocaleDateString('pt-BR') : 'Não definido'} · Nível {c.requiredLevel} {c.dueAt && <span className={Date.parse(c.dueAt+'T23:59:59') < Date.now() ? 'font-extrabold text-rose-700' : Math.ceil((Date.parse(c.dueAt+'T23:59:59')-Date.now())/86400000) <= 3 ? 'font-extrabold text-amber-700' : 'text-emerald-700'}>{Date.parse(c.dueAt+'T23:59:59') < Date.now() ? ' · Prazo vencido' : Math.ceil((Date.parse(c.dueAt+'T23:59:59')-Date.now())/86400000) <= 3 ? ' · Vence em breve' : ' · Dentro do prazo'}</span>}</p></div><span className={'rounded-full px-3 py-1 text-xs font-bold '+(c.status==='signed'?'bg-emerald-100 text-emerald-800':c.status==='cancelled'?'bg-slate-100 text-slate-600':'bg-amber-100 text-amber-800')}>{c.status==='signed'?'Assinado':c.status==='cancelled'?'Cancelado':'Aguardando assinatura'}</span></div>
        <div className="mt-2 space-y-1">{(c.signers?.length?c.signers:(c.recipientEmail?[{email:c.recipientEmail,role:'Contratante',required:true}]:[])).map((sg,i)=>{const signed=(signatures[c.id]||[]).find(x=>x.email.toLowerCase()===sg.email.toLowerCase());return <p key={i} className="text-xs"><span className="font-bold">{sg.role} — {sg.email}:</span> <span className={signed?'text-emerald-700':'text-amber-700'}>{signed?'Assinou':'Pendente'}</span></p>;})}</div>
        <div className="mt-3 flex flex-wrap gap-2"><button onClick={()=>{setSelected(c);clearSignature();}} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700">Visualizar / {canSign?'Assinar':'Abrir'}</button><button onClick={()=>downloadContract(c)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700">Imprimir / Salvar PDF</button>{isAdmin && c.status!=='cancelled' && <button onClick={()=>void createShareLink(c)} className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-800"><Link2 className="h-3.5 w-3.5"/> Criar link (7 dias)</button>}{isAdmin && c.status==='pending' && <button onClick={()=>void cancelContract(c)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700"><XCircle className="h-3.5 w-3.5"/> Cancelar</button>}</div>
        {shareLinks[c.id] && <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2"><input readOnly value={shareLinks[c.id]} className="min-w-0 flex-1 bg-transparent text-xs text-slate-600"/><button onClick={()=>void navigator.clipboard.writeText(shareLinks[c.id])} className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800"><Copy className="h-3.5 w-3.5"/> Copiar</button><button onClick={()=>void revokeShareLink(c)} className="text-xs font-bold text-rose-700">Revogar</button></div>}
      </article>)}
    </section>
    {selected && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"><div className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-black">{selected.title}</h2><p className="text-xs text-slate-500">{selected.storeName} · {selected.recipientEmails?.join(', ') || selected.recipientEmail}</p></div><button onClick={()=>setSelected(null)} aria-label="Fechar"><XCircle className="h-6 w-6 text-slate-400"/></button></div><pre className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-7 text-slate-800">{selected.content}</pre>
      {canSign && <div className="mt-5 space-y-3 border-t border-slate-200 pt-4"><h3 className="font-extrabold">Assinatura como {currentSigner?.role}</h3>{selected.requiredLevel===3 && <><p className="text-xs text-slate-500">Desenhe sua rubrica abaixo. Use o dedo no celular ou o mouse no computador.</p><canvas ref={canvasRef} width={640} height={180} onPointerDown={startDrawing} onPointerMove={draw} onPointerUp={finishDrawing} onPointerCancel={finishDrawing} className="w-full touch-none rounded-xl border border-dashed border-slate-400 bg-white"/><button onClick={clearSignature} className="text-xs font-bold text-slate-600">Limpar assinatura</button></>}<p className="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">Ao confirmar, declaro que li o contrato integralmente e concordo com seus termos. A assinatura ficará vinculada à conta Google autenticada, à data/hora e às evidências técnicas registradas.</p><button disabled={saving} onClick={()=>void signContract()} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><FileSignature className="h-4 w-4"/> Confirmar e assinar</button></div>}
    </div></div>}
  </div>;
};
