import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocsFromServer, limit, orderBy, query } from 'firebase/firestore';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AlertCircle, CalendarDays, Download, FilePlus2, FileText, History, Loader2, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { db, auth } from '../../lib/firebase';
import { ServiceRecord, StoreProfile, UserProfile, VisitaRecord } from '../../types';
import { formatCurrency } from '../../utils/formatters';

type DocumentType = 'orcamento' | 'visita' | 'servico' | 'laudo' | 'recibo' | 'personalizado';
type QuoteItem = { description: string; quantity: number; unit: string; unitPrice: number };
type DocumentForm = {
  type: DocumentType;
  title: string;
  date: string;
  storeId: string;
  clientName: string;
  clientDocument: string;
  address: string;
  phone: string;
  email: string;
  reference: string;
  technician: string;
  purpose: string;
  description: string;
  findings: string;
  recommendations: string;
  notes: string;
  validity: string;
  paymentTerms: string;
  items: QuoteItem[];
  discount: number;
  receiptAmount: number;
  receiptPurpose: string;
  signer: string;
  signerRole: string;
  photoLinks: string;
};

type SavedDocument = {
  id: string;
  type: DocumentType;
  title: string;
  clientName: string;
  createdAt: string;
  formData: DocumentForm;
};

const ADMIN_EMAIL = 'empreiteirosaminesoficial@gmail.com';
const typeLabels: Record<DocumentType, string> = {
  orcamento: 'Orçamento',
  visita: 'Relatório de visita técnica',
  servico: 'Relatório de serviço',
  laudo: 'Laudo técnico',
  recibo: 'Recibo',
  personalizado: 'Documento personalizado',
};

const emptyForm = (): DocumentForm => ({
  type: 'orcamento',
  title: 'Orçamento de serviços',
  date: new Date().toISOString().slice(0, 10),
  storeId: '',
  clientName: '',
  clientDocument: '',
  address: '',
  phone: '',
  email: '',
  reference: '',
  technician: '',
  purpose: '',
  description: '',
  findings: '',
  recommendations: '',
  notes: '',
  validity: '15 dias',
  paymentTerms: '',
  items: [{ description: '', quantity: 1, unit: 'serviço', unitPrice: 0 }],
  discount: 0,
  receiptAmount: 0,
  receiptPurpose: '',
  signer: '',
  signerRole: 'Responsável técnico',
  photoLinks: '',
});

function parsePhotoLinks(value: string): string[] {
  return value.split(/\r?\n/).map((item) => item.trim()).filter((item) => /^https?:\/\//i.test(item)).slice(0, 8);
}

function createPdf(data: DocumentForm): jsPDF {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 18;
  const usableWidth = pageWidth - margin * 2;
  let y = 20;
  const line = (label: string, value: string) => {
    if (!value.trim()) return;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.text(label, margin, y);
    pdf.setFont('helvetica', 'normal');
    const lines = pdf.splitTextToSize(value, usableWidth - 32);
    pdf.text(lines, margin + 32, y);
    y += Math.max(6, lines.length * 4.5);
  };
  const paragraph = (heading: string, value: string) => {
    if (!value.trim()) return;
    if (y > 255) { pdf.addPage(); y = 20; }
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.setTextColor(20, 83, 45);
    pdf.text(heading.toUpperCase(), margin, y);
    y += 6;
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(45, 55, 72);
    pdf.setFontSize(9);
    const lines = pdf.splitTextToSize(value, usableWidth);
    pdf.text(lines, margin, y);
    y += lines.length * 4.6 + 5;
  };

  pdf.setFillColor(20, 83, 45);
  pdf.rect(0, 0, pageWidth, 37, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(17);
  pdf.text('EMPREITEIRO SAMINÊS', margin, 17);
  pdf.setFontSize(8);
  pdf.setFont('helvetica', 'normal');
  pdf.text('DOCUMENTO PROFISSIONAL', margin, 25);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.text(typeLabels[data.type].toUpperCase(), pageWidth - margin, 17, { align: 'right' });
  pdf.setFontSize(8);
  pdf.setFont('helvetica', 'normal');
  pdf.text(new Date(data.date + 'T12:00:00').toLocaleDateString('pt-BR'), pageWidth - margin, 25, { align: 'right' });

  y = 48;
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text(data.title || typeLabels[data.type], margin, y);
  y += 10;
  pdf.setDrawColor(203, 213, 225);
  pdf.line(margin, y - 4, pageWidth - margin, y - 4);
  pdf.setFontSize(9);
  pdf.setTextColor(45, 55, 72);
  line('Cliente:', data.clientName);
  line('CPF/CNPJ:', data.clientDocument);
  line('Endereço:', data.address);
  line('Telefone:', data.phone);
  line('E-mail:', data.email);
  line('Referência:', data.reference);
  line('Responsável:', data.technician);

  if (data.type === 'orcamento') {
    paragraph('Descrição do orçamento', data.description);
    const rows = data.items.filter((item) => item.description.trim()).map((item) => [
      item.description,
      String(item.quantity),
      item.unit,
      formatCurrency(item.unitPrice),
      formatCurrency(item.quantity * item.unitPrice),
    ]);
    if (rows.length) {
      autoTable(pdf, {
        startY: y + 2,
        head: [['Descrição', 'Qtd.', 'Un.', 'Valor unit.', 'Total']],
        body: rows,
        margin: { left: margin, right: margin },
        styles: { fontSize: 8, cellPadding: 2.5 },
        headStyles: { fillColor: [20, 83, 45] },
      });
      y = (pdf as any).lastAutoTable.finalY + 8;
    }
    const subtotal = data.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const total = Math.max(0, subtotal - (Number(data.discount) || 0));
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.text('Subtotal: ' + formatCurrency(subtotal), pageWidth - margin, y, { align: 'right' }); y += 6;
    pdf.text('Desconto: ' + formatCurrency(Number(data.discount) || 0), pageWidth - margin, y, { align: 'right' }); y += 7;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.setTextColor(20, 83, 45);
    pdf.text('TOTAL: ' + formatCurrency(total), pageWidth - margin, y, { align: 'right' }); y += 10;
    paragraph('Validade da proposta', data.validity);
    paragraph('Condições de pagamento', data.paymentTerms);
  } else if (data.type === 'visita') {
    line('Finalidade:', data.purpose);
    paragraph('Descrição da visita', data.description);
    paragraph('Constatações técnicas', data.findings);
    paragraph('Recomendações', data.recommendations);
  } else if (data.type === 'servico') {
    paragraph('Serviço executado', data.description);
    paragraph('Atividades e procedimentos', data.findings);
    paragraph('Resultado / conclusão', data.recommendations);
  } else if (data.type === 'laudo') {
    paragraph('Objeto da avaliação', data.description);
    paragraph('Análise técnica', data.findings);
    paragraph('Conclusão e recomendações', data.recommendations);
  } else if (data.type === 'recibo') {
    paragraph('Recebi de', data.clientName);
    paragraph('Referente a', data.receiptPurpose || data.description);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    pdf.text('Valor recebido: ' + formatCurrency(Number(data.receiptAmount) || 0), margin, y);
    y += 12;
  } else {
    paragraph('Conteúdo', data.description);
    paragraph('Detalhes', data.findings);
    paragraph('Observações', data.recommendations);
  }
  paragraph('Observações', data.notes);
  const links = parsePhotoLinks(data.photoLinks);
  if (links.length) paragraph('Fotos e anexos (links)', links.join('\n'));
  if (data.signer) {
    if (y > 255) { pdf.addPage(); y = 25; }
    y += 12;
    pdf.setDrawColor(100, 116, 139);
    pdf.line(margin + 18, y, pageWidth - margin - 18, y);
    y += 5;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.text(data.signer, pageWidth / 2, y, { align: 'center' });
    y += 5;
    pdf.setFont('helvetica', 'normal');
    pdf.text(data.signerRole, pageWidth / 2, y, { align: 'center' });
  }
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text('Empreiteiro Saminês • Documento gerado pelo sistema', margin, 287);
    pdf.text('Página ' + page + ' de ' + pages, pageWidth - margin, 287, { align: 'right' });
  }
  return pdf;
}

interface GeradorPDFPageProps {
  user: UserProfile | null;
  stores: StoreProfile[];
  services: ServiceRecord[];
  visits: VisitaRecord[];
}

export const GeradorPDFPage: React.FC<GeradorPDFPageProps> = ({ user, stores, services, visits }) => {
  const [form, setForm] = useState<DocumentForm>(emptyForm);
  const [history, setHistory] = useState<SavedDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const firebaseUser = auth.currentUser;
  const isAdmin = user?.role === 'admin' && firebaseUser?.email?.toLowerCase() === ADMIN_EMAIL && firebaseUser?.emailVerified === true;

  const loadHistory = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');
    try {
      const result = await getDocsFromServer(query(collection(db, 'adminDocuments'), orderBy('createdAt', 'desc'), limit(50)));
      setHistory(result.docs.map((entry) => ({ id: entry.id, ...(entry.data() as Omit<SavedDocument, 'id'>) })));
    } catch (err) {
      console.error('[Gerador PDF] Falha ao carregar histórico:', err);
      setError('Não foi possível carregar o histórico. Verifique a conexão e as regras do Firestore.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => { void loadHistory(); }, [loadHistory]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const subtotal = useMemo(() => form.items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), 0), [form.items]);
  const total = Math.max(0, subtotal - (Number(form.discount) || 0));

  const update = <K extends keyof DocumentForm>(key: K, value: DocumentForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const changeType = (type: DocumentType) => {
    setForm((current) => ({ ...current, type, title: typeLabels[type] }));
  };

  const selectStore = (storeId: string) => {
    const store = stores.find((item) => item.id === storeId);
    setForm((current) => ({
      ...current,
      storeId,
      clientName: store?.nomeFantasia || current.clientName,
      clientDocument: store?.cnpj || current.clientDocument,
      address: [store?.logradouro, store?.numero, store?.bairro, store?.municipio, store?.uf].filter(Boolean).join(', ') || current.address,
      phone: store?.telefone || current.phone,
      email: store?.ownerEmail || store?.email || current.email,
    }));
  };

  const selectVisit = (id: string) => {
    const visit = visits.find((item) => item.id === id);
    if (!visit) return;
    setForm((current) => ({
      ...current,
      type: 'visita',
      title: typeLabels.visita,
      clientName: visit.clientName,
      address: visit.address || current.address,
      date: visit.date || current.date,
      technician: visit.technician || current.technician,
      purpose: visit.purpose || current.purpose,
      reference: visit.notificationTitle || current.reference,
      description: visit.notes || current.description,
      photoLinks: (visit.photos || []).filter((photo) => /^https?:\/\//i.test(photo)).slice(0, 8).join('\n'),
      storeId: visit.storeId || current.storeId,
    }));
  };

  const selectService = (id: string) => {
    const service = services.find((item) => item.id === id);
    if (!service) return;
    setForm((current) => ({
      ...current,
      type: 'servico',
      title: typeLabels.servico,
      storeId: service.storeId,
      clientName: service.storeName,
      clientDocument: service.storeCnpj,
      date: service.date,
      reference: service.serviceTitle || service.description,
      description: service.description,
      technician: current.technician,
      notes: service.notes || current.notes,
    }));
  };

  const generate = async (data: DocumentForm, shouldSave: boolean) => {
    if (!data.clientName.trim()) {
      setError('Informe ou selecione o cliente antes de gerar o PDF.');
      return;
    }
    setError('');
    setMessage('');
    if (shouldSave) {
      if (!isAdmin) { setError('Somente o administrador pode salvar documentos no histórico.'); return; }
      setSaving(true);
      try {
        const now = new Date().toISOString();
        await addDoc(collection(db, 'adminDocuments'), {
          type: data.type,
          title: data.title || typeLabels[data.type],
          clientName: data.clientName,
          createdAt: now,
          createdByUid: auth.currentUser?.uid,
          createdByEmail: auth.currentUser?.email,
          formData: data,
        });
        setMessage('Documento salvo no histórico do ADM.');
        await loadHistory();
      } catch (err) {
        console.error('[Gerador PDF] Falha ao salvar documento:', err);
        setError('Não foi possível salvar no histórico. O PDF ainda pode ser baixado sem salvar.');
        setSaving(false);
        return;
      } finally {
        setSaving(false);
      }
    }
    const pdf = createPdf(data);
    const safeName = (data.title || typeLabels[data.type]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
    pdf.save((safeName || 'documento') + '-' + data.date + '.pdf');
  };

  const previewDocument = (data: DocumentForm) => {
    const nextUrl = URL.createObjectURL(createPdf(data).output('blob'));
    setPreviewUrl(nextUrl);
  };

  const openSaved = (entry: SavedDocument) => {
    previewDocument(entry.formData);
  };

  const removeSaved = async (entry: SavedDocument) => {
    if (!window.confirm('Excluir este documento do histórico do ADM?')) return;
    try {
      await deleteDoc(doc(db, 'adminDocuments', entry.id));
      setHistory((current) => current.filter((item) => item.id !== entry.id));
      setMessage('Documento removido do histórico.');
    } catch (err) {
      console.error('[Gerador PDF] Falha ao excluir documento:', err);
      setError('Não foi possível excluir este documento.');
    }
  };

  const addItem = () => update('items', [...form.items, { description: '', quantity: 1, unit: 'un', unitPrice: 0 }]);
  const updateItem = (index: number, field: keyof QuoteItem, value: string | number) => {
    update('items', form.items.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  };

  if (!isAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">Acesso restrito ao administrador.</div>;
  }

  const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100';
  const labelClass = 'mb-1 block text-xs font-bold text-slate-700';

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-950 to-emerald-800 p-5 text-white sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-white/10 p-3"><FilePlus2 className="h-6 w-6 text-amber-300" /></div>
          <div><h1 className="text-xl font-extrabold">Gerador PDF</h1><p className="text-xs text-emerald-100">Orçamentos, relatórios e documentos profissionais</p></div>
        </div>
        <button type="button" onClick={() => { setForm(emptyForm()); setError(''); setMessage(''); }} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 px-3 py-2 text-xs font-bold hover:bg-white/10"><Plus className="h-4 w-4" /> Novo documento</button>
      </div>

      {(error || message) && <div className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error ? <AlertCircle className="h-4 w-4 shrink-0" /> : <Save className="h-4 w-4 shrink-0" />}{error || message}</div>}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,0.9fr)]">
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><label className={labelClass}>Tipo de documento</label><select className={inputClass} value={form.type} onChange={(e) => changeType(e.target.value as DocumentType)}>{Object.entries(typeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
            <div><label className={labelClass}>Data do documento</label><input className={inputClass} type="date" value={form.date} onChange={(e) => update('date', e.target.value)} /></div>
          </div>
          <div><label className={labelClass}>Título</label><input className={inputClass} value={form.title} onChange={(e) => update('title', e.target.value)} placeholder="Título que aparecerá no PDF" /></div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><label className={labelClass}>Preencher com estabelecimento cadastrado</label><select className={inputClass} value={form.storeId} onChange={(e) => selectStore(e.target.value)}><option value="">Selecionar estabelecimento...</option>{stores.map((store) => <option key={store.id} value={store.id}>{store.nomeFantasia} — {store.cnpj}</option>)}</select></div>
            <div><label className={labelClass}>Importar visita técnica</label><select className={inputClass} defaultValue="" onChange={(e) => selectVisit(e.target.value)}><option value="">Não importar</option>{visits.map((visit) => <option key={visit.id} value={visit.id}>{visit.date} • {visit.clientName}</option>)}</select></div>
          </div>
          <div><label className={labelClass}>Importar serviço registrado</label><select className={inputClass} defaultValue="" onChange={(e) => selectService(e.target.value)}><option value="">Não importar</option>{services.map((service) => <option key={service.id} value={service.id}>{service.date} • {service.storeName} • {service.serviceTitle || service.description.slice(0, 45)}</option>)}</select></div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><label className={labelClass}>Cliente / responsável *</label><input className={inputClass} value={form.clientName} onChange={(e) => update('clientName', e.target.value)} /></div>
            <div><label className={labelClass}>CPF/CNPJ</label><input className={inputClass} value={form.clientDocument} onChange={(e) => update('clientDocument', e.target.value)} /></div>
            <div><label className={labelClass}>Telefone</label><input className={inputClass} value={form.phone} onChange={(e) => update('phone', e.target.value)} /></div>
            <div><label className={labelClass}>E-mail</label><input className={inputClass} type="email" value={form.email} onChange={(e) => update('email', e.target.value)} /></div>
          </div>
          <div><label className={labelClass}>Endereço do local</label><input className={inputClass} value={form.address} onChange={(e) => update('address', e.target.value)} /></div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><label className={labelClass}>Responsável / técnico</label><input className={inputClass} value={form.technician} onChange={(e) => update('technician', e.target.value)} /></div>
            <div><label className={labelClass}>Referência / assunto</label><input className={inputClass} value={form.reference} onChange={(e) => update('reference', e.target.value)} /></div>
          </div>

          {form.type === 'orcamento' && <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3"><div className="flex items-center justify-between"><h3 className="text-sm font-extrabold text-emerald-950">Itens do orçamento</h3><button type="button" onClick={addItem} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-bold text-white"><Plus className="h-3.5 w-3.5" /> Adicionar item</button></div>{form.items.map((item, index) => <div key={index} className="grid grid-cols-1 gap-2 rounded-lg bg-white p-3 sm:grid-cols-[minmax(0,1fr)_75px_90px_110px_30px]"><input className={inputClass} placeholder="Descrição do item" value={item.description} onChange={(e) => updateItem(index, 'description', e.target.value)} /><input className={inputClass} type="number" min="0" step="0.01" placeholder="Qtd." value={item.quantity} onChange={(e) => updateItem(index, 'quantity', Number(e.target.value))} /><input className={inputClass} placeholder="Unidade" value={item.unit} onChange={(e) => updateItem(index, 'unit', e.target.value)} /><input className={inputClass} type="number" min="0" step="0.01" placeholder="Valor unit." value={item.unitPrice} onChange={(e) => updateItem(index, 'unitPrice', Number(e.target.value))} /><button type="button" title="Remover item" onClick={() => update('items', form.items.filter((_, i) => i !== index))} className="rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 className="mx-auto h-4 w-4" /></button></div>)}<div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><div><label className={labelClass}>Desconto (R$)</label><input className={inputClass} type="number" min="0" step="0.01" value={form.discount} onChange={(e) => update('discount', Number(e.target.value))} /></div><div><label className={labelClass}>Validade</label><input className={inputClass} value={form.validity} onChange={(e) => update('validity', e.target.value)} /></div><div className="rounded-xl bg-emerald-900 p-3 text-white"><span className="text-xs text-emerald-100">Total do orçamento</span><strong className="mt-1 block text-lg">{formatCurrency(total)}</strong></div></div><div><label className={labelClass}>Condições de pagamento</label><textarea className={inputClass} rows={2} value={form.paymentTerms} onChange={(e) => update('paymentTerms', e.target.value)} /></div></div>}

          {form.type === 'recibo' && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><div><label className={labelClass}>Valor recebido (R$)</label><input className={inputClass} type="number" min="0" step="0.01" value={form.receiptAmount} onChange={(e) => update('receiptAmount', Number(e.target.value))} /></div><div><label className={labelClass}>Referente a</label><input className={inputClass} value={form.receiptPurpose} onChange={(e) => update('receiptPurpose', e.target.value)} /></div></div>}

          {form.type === 'visita' && <div><label className={labelClass}>Finalidade da visita</label><input className={inputClass} value={form.purpose} onChange={(e) => update('purpose', e.target.value)} placeholder="Vistoria, orçamento, acompanhamento..." /></div>}
          <div><label className={labelClass}>{form.type === 'visita' ? 'Descrição da visita' : form.type === 'servico' ? 'Serviço executado' : form.type === 'laudo' ? 'Objeto da avaliação' : 'Descrição / conteúdo'}</label><textarea className={inputClass} rows={3} value={form.description} onChange={(e) => update('description', e.target.value)} /></div>
          {form.type !== 'orcamento' && form.type !== 'recibo' && <><div><label className={labelClass}>{form.type === 'visita' ? 'Constatações técnicas' : form.type === 'laudo' ? 'Análise técnica' : 'Detalhes / atividades realizadas'}</label><textarea className={inputClass} rows={4} value={form.findings} onChange={(e) => update('findings', e.target.value)} /></div><div><label className={labelClass}>Conclusão / recomendações</label><textarea className={inputClass} rows={3} value={form.recommendations} onChange={(e) => update('recommendations', e.target.value)} /></div></>}
          <div><label className={labelClass}>Observações adicionais</label><textarea className={inputClass} rows={2} value={form.notes} onChange={(e) => update('notes', e.target.value)} /></div>
          <div><label className={labelClass}>Links de fotos/anexos (um link por linha)</label><textarea className={inputClass} rows={2} value={form.photoLinks} onChange={(e) => update('photoLinks', e.target.value)} placeholder="https://..." /></div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><div><label className={labelClass}>Nome para assinatura</label><input className={inputClass} value={form.signer} onChange={(e) => update('signer', e.target.value)} /></div><div><label className={labelClass}>Cargo / identificação</label><input className={inputClass} value={form.signerRole} onChange={(e) => update('signerRole', e.target.value)} /></div></div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={() => previewDocument(form)} className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-bold text-indigo-800 hover:bg-indigo-100"><FileText className="h-4 w-4" /> Visualizar PDF</button><button type="button" disabled={saving} onClick={() => void generate(form, false)} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"><Download className="h-4 w-4" /> Gerar PDF</button><button type="button" disabled={saving} onClick={() => void generate(form, true)} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar no histórico e gerar</button></div>
        </section>

        <aside className="h-fit space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900"><History className="h-4 w-4 text-emerald-700" /> Histórico do ADM</h2><button type="button" onClick={() => void loadHistory()} disabled={loading} title="Atualizar histórico" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}</button></div>
          <p className="text-xs text-slate-500">Os últimos 50 documentos ficam salvos no Firestore e podem ser gerados novamente.</p>
          {loading ? <div className="py-8 text-center text-xs text-slate-500"><Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />Carregando histórico...</div> : history.length === 0 ? <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500"><FileText className="mx-auto mb-2 h-6 w-6 text-slate-300" />Nenhum documento salvo ainda.</div> : <div className="max-h-[720px] space-y-2 overflow-y-auto">{history.map((entry) => <div key={entry.id} className="rounded-xl border border-slate-200 p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><strong className="block truncate text-xs text-slate-900">{entry.title}</strong><span className="mt-1 block text-[11px] text-slate-500">{typeLabels[entry.type] || 'Documento'} • {entry.clientName}</span><span className="mt-1 block text-[10px] text-slate-400">{new Date(entry.createdAt).toLocaleString('pt-BR')}</span></div><span className="rounded-lg bg-emerald-50 p-2 text-emerald-700"><FileText className="h-4 w-4" /></span></div><div className="mt-2 flex justify-end gap-2"><button type="button" onClick={() => openSaved(entry)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white"><FileText className="h-3 w-3" /> Visualizar</button><button type="button" onClick={() => void removeSaved(entry)} title="Excluir do histórico" className="rounded-lg border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"><Trash2 className="h-3.5 w-3.5" /></button></div></div>)}</div>}
          <div className="rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600"><CalendarDays className="mb-1 h-4 w-4 text-slate-500" />O histórico é administrativo e protegido pelas regras do Firestore. Clientes não têm permissão para consultar esses documentos.</div>
        </aside>
      </div>
      {previewUrl && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-900">Pré-visualização do documento</h2>
          <div className="flex gap-2">
            <button type="button" onClick={() => window.open(previewUrl, "_blank", "noopener,noreferrer")} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white"><Download className="mr-1 inline h-3.5 w-3.5" /> Abrir / imprimir</button>
            <button type="button" onClick={() => setPreviewUrl(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700">Fechar</button>
          </div>
        </div>
        <iframe src={previewUrl} title="Pré-visualização do PDF" className="h-[75vh] min-h-[480px] w-full rounded-xl border border-slate-200" />
      </section>}
    </div>
  );
};
