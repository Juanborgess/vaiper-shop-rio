import { useState, useRef, useEffect } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';

const MONTHS_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const pad2 = (n) => String(n).padStart(2, '0');
export const toIsoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const formatBr = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

const getPresetRange = (presetId) => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (presetId === 'hoje') return { start: toIsoDate(today), end: toIsoDate(today), label: 'Hoje' };
  if (presetId === 'ontem') {
    const y = new Date(today);
    y.setDate(y.getDate() - 1);
    return { start: toIsoDate(y), end: toIsoDate(y), label: 'Ontem' };
  }
  if (presetId === '7') {
    const s = new Date(today);
    s.setDate(s.getDate() - 6);
    return { start: toIsoDate(s), end: toIsoDate(today), label: 'Últimos 7 dias' };
  }
  if (presetId === '30') {
    const s = new Date(today);
    s.setDate(s.getDate() - 29);
    return { start: toIsoDate(s), end: toIsoDate(today), label: 'Últimos 30 dias' };
  }
  if (presetId === 'mes') {
    const s = new Date(today.getFullYear(), today.getMonth(), 1);
    return { start: toIsoDate(s), end: toIsoDate(today), label: 'Este mês' };
  }
  if (presetId === 'mes_passado') {
    const s = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const e = new Date(today.getFullYear(), today.getMonth(), 0);
    return { start: toIsoDate(s), end: toIsoDate(e), label: 'Mês passado' };
  }
  if (presetId === 'tudo') {
    return { start: '2024-01-01', end: toIsoDate(today), label: 'Todo período' };
  }
  return { start: toIsoDate(today), end: toIsoDate(today), label: 'Hoje' };
};

const PRESETS = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'ontem', label: 'Ontem' },
  { id: '7', label: '7 dias' },
  { id: '30', label: '30 dias' },
  { id: 'mes', label: 'Este mês' },
  { id: 'mes_passado', label: 'Mês passado' },
  { id: 'tudo', label: 'Todo período' },
];

const DateRangePicker = ({ startDate, endDate, onChange }) => {
  const [open, setOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const [activePreset, setActivePreset] = useState('7');
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth());
  const containerRef = useRef(null);

  useEffect(() => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
  }, [startDate, endDate]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const calendarCells = [];
  for (let i = 0; i < firstDayOfMonth; i++) calendarCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    calendarCells.push(toIsoDate(new Date(viewYear, viewMonth, d)));
  }

  const handleDayClick = (iso) => {
    setActivePreset('custom');
    if (!draftStart || (draftStart && draftEnd)) {
      setDraftStart(iso);
      setDraftEnd('');
    } else if (iso < draftStart) {
      setDraftEnd(draftStart);
      setDraftStart(iso);
    } else {
      setDraftEnd(iso);
    }
  };

  const handlePresetClick = (presetId) => {
    const range = getPresetRange(presetId);
    setActivePreset(presetId);
    setDraftStart(range.start);
    setDraftEnd(range.end);
    onChange({ startDate: range.start, endDate: range.end });
    setOpen(false);
  };

  const handleApply = () => {
    const finalStart = draftStart || startDate;
    const finalEnd = draftEnd || finalStart;
    onChange({ startDate: finalStart, endDate: finalEnd });
    setOpen(false);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const buttonLabel =
    startDate === endDate
      ? formatBr(startDate)
      : `${formatBr(startDate)} — ${formatBr(endDate)}`;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full sm:w-auto inline-flex items-center justify-between sm:justify-center gap-2.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#171923] to-[#1d1830] border border-cyan-neon/40 hover:border-cyan-neon text-white text-xs font-bold shadow-[0_0_18px_rgba(0,229,255,0.12)] transition-all"
      >
        <span className="inline-flex items-center gap-2">
          <CalendarDays size={15} className="text-cyan-neon shrink-0" />
          <span>{buttonLabel}</span>
        </span>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] sm:hidden"
            onClick={() => setOpen(false)}
          />
          <div className="fixed inset-x-3 top-20 sm:inset-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 z-50 sm:w-[480px] max-w-[calc(100vw-24px)] rounded-2xl bg-[#11131a] border border-cyan-neon/35 shadow-2xl shadow-black/90 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.07] bg-gradient-to-r from-cyan-neon/10 via-purple-electric/10 to-transparent">
              <span className="text-xs font-black uppercase tracking-wider text-white">
                Selecionar Período
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
              >
                <X size={14} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 max-h-[75vh] overflow-y-auto">
              {/* Presets Sidebar */}
              <div className="sm:col-span-4 p-2.5 border-b sm:border-b-0 sm:border-r border-white/[0.07] flex flex-wrap sm:flex-col gap-1 bg-black/25">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePresetClick(p.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-left transition-all ${
                      activePreset === p.id
                        ? 'bg-gradient-to-r from-cyan-neon to-purple-electric text-eerie-black shadow-md'
                        : 'text-neutral-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Interactive Calendar */}
              <div className="sm:col-span-8 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={prevMonth}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-cyan-neon/20 text-neutral-300 hover:text-cyan-neon transition-colors"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span className="text-xs font-black uppercase tracking-wider text-white">
                    {MONTHS_PT[viewMonth]} {viewYear}
                  </span>
                  <button
                    type="button"
                    onClick={nextMonth}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-cyan-neon/20 text-neutral-300 hover:text-cyan-neon transition-colors"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEKDAYS_PT.map((w) => (
                    <span key={w} className="text-[10px] font-bold uppercase text-neutral-500 py-1">
                      {w}
                    </span>
                  ))}
                  {calendarCells.map((iso, idx) => {
                    if (!iso) return <span key={`empty-${idx}`} />;
                    const dayNum = Number(iso.slice(-2));
                    const isStart = iso === draftStart;
                    const isEnd = iso === draftEnd;
                    const inRange = draftStart && draftEnd && iso > draftStart && iso < draftEnd;
                    const isToday = iso === toIsoDate(new Date());

                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => handleDayClick(iso)}
                        className={`h-8 rounded-lg text-xs font-bold transition-all ${
                          isStart || isEnd
                            ? 'bg-gradient-to-br from-cyan-neon to-purple-electric text-eerie-black shadow-[0_0_12px_rgba(0,229,255,0.45)]'
                            : inRange
                            ? 'bg-cyan-neon/20 text-cyan-200'
                            : isToday
                            ? 'border border-purple-electric/60 text-purple-300 hover:bg-white/10'
                            : 'text-neutral-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
                  <span className="text-[11px] text-neutral-400">
                    {draftStart ? formatBr(draftStart) : '...'} → {draftEnd ? formatBr(draftEnd) : formatBr(draftStart) || '...'}
                  </span>
                  <button
                    type="button"
                    onClick={handleApply}
                    className="px-3.5 py-1.5 rounded-lg bg-cyan-neon hover:bg-cyan-400 text-eerie-black font-black text-xs uppercase tracking-wider transition-colors"
                  >
                    Aplicar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default DateRangePicker;
