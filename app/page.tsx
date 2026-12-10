'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { addWeeks, addDays, format, startOfWeek, subWeeks, getMonth, getWeekOfMonth, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isToday, addMonths, subMonths, isSameWeek } from 'date-fns';
import { ChevronLeft, ChevronRight, Save, Download, Loader2, Database, FolderKanban, Calendar as CalendarIcon, Upload, CloudDownload, Copy, Check, Mail, FileSpreadsheet } from 'lucide-react';
import { generateDocx } from '@/lib/docxGenerator'; // Need to move this or re-create
import { useRef } from 'react';


// Moving types here or importing
export interface ReportItem {
  id: string;
  division: string;
  project: string;
  prev_progress: string; // Adjusted to match DB
  curr_progress: string; // Adjusted to match DB
  remarks: string;
}

export default function Dashboard() {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = useState(addWeeks(new Date(), 1));
  const [items, setItems] = useState<ReportItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [availableProjects, setAvailableProjects] = useState<{ id: string, name: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/projects')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) setAvailableProjects(data);
      })
      .catch(console.error);
  }, []);

  const weekStartDate = startOfWeek(selectedDate, { weekStartsOn: 1 });
  const weekStart = format(weekStartDate, 'yyyy-MM-dd');
  const thursday = addDays(weekStartDate, 3);
  const reportYear = thursday.getFullYear();
  const displayMonth = thursday.getMonth() + 1;
  const displayWeek = Math.ceil(thursday.getDate() / 7);
  const shortYear = String(reportYear).slice(-2);

  // Email Copy States
  const [recipientEmail, setRecipientEmail] = useState('노진관 <sharpnoh@geostory.co.kr>');
  const [senderName, setSenderName] = useState('이재현');
  const [earlyReason, setEarlyReason] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const divisionName = items.length > 0 && items[0].division ? items[0].division : '기획실';
  const emailSubject = `[주간보고] ${displayMonth}월 ${displayWeek}주차 주간보고 드립니다`;
  const docFileName = `${reportYear}_${displayMonth}월${displayWeek}주차_${divisionName}_주간보고자료_v1.0.docx`;

  const buildSummaryText = () => {
    const lines: string[] = [];
    items.forEach((item) => {
      if (!item.project && !item.curr_progress && !item.prev_progress) return;
      const projectName = item.project || '기타 업무';
      lines.push(`■ ${projectName}`);
      if (item.curr_progress) {
        item.curr_progress.split('\n').filter(l => l.trim().length > 0).forEach(line => {
          lines.push(`  - ${line.startsWith('-') ? line.slice(1).trim() : line.trim()}`);
        });
      } else if (item.prev_progress) {
        item.prev_progress.split('\n').filter(l => l.trim().length > 0).forEach(line => {
          lines.push(`  - (지난주) ${line.startsWith('-') ? line.slice(1).trim() : line.trim()}`);
        });
      }
      if (item.remarks) {
        lines.push(`  (비고: ${item.remarks})`);
      }
      lines.push('');
    });
    return lines.join('\n').trim();
  };

  const summaryText = buildSummaryText();
  const emailBody = `안녕하십니까!! ${senderName}입니다\n\n${
    earlyReason.trim()
      ? `${earlyReason.trim()} '${shortYear}년 ${displayMonth}월 ${displayWeek}주차 주간보고 미리 송부드립니다`
      : `'${shortYear}년 ${displayMonth}월 ${displayWeek}주차 주간보고 송부드립니다`
  }${summaryText ? `\n\n${summaryText}` : ''}\n\n감사합니다\n${senderName} 드림`;

  const handleCopyText = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch (e) {
      console.error('Copy failed', e);
    }
  };

  const ERP_MAIL_URL = 'https://group.geostory.co.kr/#/UD/UDA/UDA0000?specialLnb=Y&moduleCode=UD&menuCode=UDA&pageCode=UDA0140&mailKind=plain';

  const handleOpenErpMail = async () => {
    const payload = JSON.stringify({
      __geoweek_erp_mail__: true,
      to: recipientEmail,
      subject: emailSubject,
      body: emailBody,
    });
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedField('erp');
      setTimeout(() => setCopiedField(null), 3000);
    } catch (e) {
      console.error('Copy failed', e);
    }
    window.open(ERP_MAIL_URL, '_blank');
  };

  const [showCalendar, setShowCalendar] = useState(false);
  const [reportDates, setReportDates] = useState<string[]>([]);
  const [calendarMonth, setCalendarMonth] = useState(new Date());

  // Fetch Report Dates for Calendar
  useEffect(() => {
    if (showCalendar) {
      fetch('/api/reports/status')
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data)) setReportDates(data);
        })
        .catch(console.error);
    }
  }, [showCalendar]);

  // Calendar Logic
  const calendarDays = eachDayOfInterval({
    start: startOfWeek(startOfMonth(calendarMonth), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(calendarMonth), { weekStartsOn: 1 })
  });

  function endOfWeek(date: Date, options?: { weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6 }) {
    // simple helper since we didn't import endOfWeek
    const d = new Date(date);
    const day = d.getDay();
    const diff = (day < (options?.weekStartsOn || 0) ? 7 : 0) + 6 - day + (options?.weekStartsOn || 0);
    d.setDate(d.getDate() + diff);
    return d;
  }

  const handleDateSelect = (date: Date) => {
    const weekStart = startOfWeek(date, { weekStartsOn: 1 });
    setSelectedDate(addWeeks(weekStart, 1)); // Logic in handleNext/Prev seems to imply selectedDate is +1 week ahead? 
    // Wait, let's check existing logic:
    // const weekStart = format(startOfWeek(selectedDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
    // If selectedDate is today, startOfWeek gives this Monday.
    // The handlePrev/Next logic uses subWeeks(d, 1).
    // So if I pick a date, I should just set selectedDate to that date?
    // Let's assume selectedDate is the target reference date.
    setSelectedDate(date);
    setShowCalendar(false);
  };

  // Fetch Data
  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const res = await fetch(`/api/reports?weekStart=${weekStart}`);
        const data = await res.json();
        if (data.items) {
          setItems(data.items);
        } else {
          setItems([]); // Should ideally be handled by API returning []
        }
      } catch (e) {
        console.error("Failed to fetch", e);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [weekStart]);

  // Save Data
  const handleSave = async () => {
    setSaving(true);
    try {
      await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weekStart, items })
      });
      // Maybe show toast? Use simple alert for now or just button state
    } catch (e) {
      console.error("Save failed", e);
    } finally {
      setSaving(false);
    }
  };

  const handleBackup = () => {
    window.open('/api/backup', '_blank');
  };

  const handleDownload = async () => {
    // Logic to trigger docx download
    // We need to re-implement generateDocx on client side
    // Because `docx` runs on client fine.
    await generateDocx({ selectedDate, items });
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!confirm('DB를 복원하면 기존 데이터와 병합되거나 덮어씌워질 수 있습니다. 진행하시겠습니까?')) {
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        const res = await fetch('/api/backup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(json)
        });

        if (res.ok) {
          alert('복원이 완료되었습니다. 페이지를 새로고침합니다.');
          window.location.reload();
        } else {
          alert('복원 실패');
        }
      } catch (error) {
        console.error('File parsing error', error);
        alert('잘못된 백업 파일입니다.');
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset input
  };

  // Import Projects Handler
  const handleImportProjects = async () => {
    if (!confirm('외부 DB(gannt-j)에서 프로젝트를 가져오시겠습니까? 중복된 프로젝트는 건너뜁니다.')) return;

    setLoading(true);
    try {
      const res = await fetch('/api/projects/import', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        alert(`${data.count}개의 프로젝트를 성공적으로 가져왔습니다.`);
        // Refresh projects list
        fetch('/api/projects')
          .then(res => res.json())
          .then(data => {
            if (Array.isArray(data)) setAvailableProjects(data);
          })
          .catch(console.error);
      } else {
        alert('프로젝트 가져오기 실패: ' + (data.error || 'Unknown error'));
      }
    } catch (e) {
      console.error(e);
      alert('오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  // Geo Daily 주간 업무 내역 불러오기 (PREVIOUS WEEK 하단에 추가)
  const [importingDaily, setImportingDaily] = useState(false);
  const handleImportGeoDaily = async (rangeType: 'current' | 'prev' = 'current') => {
    setImportingDaily(true);
    try {
      const targetStart = rangeType === 'current' ? weekStartDate : subWeeks(weekStartDate, 1);
      const targetEnd = addDays(targetStart, 6);
      const startStr = format(targetStart, 'yyyy-MM-dd');
      const endStr = format(targetEnd, 'yyyy-MM-dd');

      const res = await fetch(`/api/geo-daily?startDate=${startStr}&endDate=${endStr}`);
      const data = await res.json();

      if (!res.ok) {
        alert(data.error || 'Geo Daily 데이터를 가져오지 못했습니다.');
        return;
      }

      const logs: Array<{
        id: string;
        date: string;
        content: string;
        remarks?: string;
        project_name?: string;
      }> = data.logs || [];

      // 선택한 주에 기록이 없고 현재 주차를 조회했다면 전주(startDate - 7일)도 확인 안내
      if (logs.length === 0) {
        if (rangeType === 'current') {
          const prevStart = subWeeks(weekStartDate, 1);
          const prevEnd = addDays(prevStart, 6);
          const retryPrev = confirm(
            `${startStr} ~ ${endStr} 기간에 작성된 Geo Daily 일지가 없습니다.\n전주(${format(prevStart, 'MM/dd')} ~ ${format(prevEnd, 'MM/dd')}) 일지를 대신 불러올까요?`
          );
          if (retryPrev) {
            await handleImportGeoDaily('prev');
          }
        } else {
          alert(`${startStr} ~ ${endStr} 기간에 작성된 Geo Daily 일지가 없습니다.`);
        }
        return;
      }

      // 프로젝트별로 그룹핑하여 (MM-dd) 업무내용 형식으로 변환
      const groupedByProject: Record<string, string[]> = {};
      logs.forEach((log) => {
        const projName = (log.project_name || '일반 업무').trim();
        if (!groupedByProject[projName]) groupedByProject[projName] = [];
        const dateShort = log.date ? log.date.slice(5) : ''; // 'YYYY-MM-DD' -> 'MM-DD'
        const line = `(${dateShort}) ${log.content}${log.remarks ? ` (${log.remarks})` : ''}`;
        if (!groupedByProject[projName].includes(line)) {
          groupedByProject[projName].push(line);
        }
      });

      setItems((prevItems) => {
        const updated = [...prevItems];
        const matchedProjects = new Set<string>();

        // 1. 기존 항목과 프로젝트명이 일치하면 prev_progress(PREVIOUS WEEK) 기존 내용 밑에 추가
        for (let i = 0; i < updated.length; i++) {
          const itemProj = (updated[i].project || '').trim();
          if (itemProj && groupedByProject[itemProj]) {
            matchedProjects.add(itemProj);
            const existingLines = updated[i].prev_progress
              ? updated[i].prev_progress.split('\n').map((l) => l.trim())
              : [];
            const newLines = groupedByProject[itemProj].filter(
              (line) => !existingLines.includes(line)
            );
            if (newLines.length > 0) {
              const baseText = updated[i].prev_progress.trim();
              updated[i] = {
                ...updated[i],
                prev_progress: baseText
                  ? `${baseText}\n${newLines.join('\n')}`
                  : newLines.join('\n'),
              };
            }
          }
        }

        // 2. 기존 항목에 없는 프로젝트는 새 항목으로 추가
        Object.entries(groupedByProject).forEach(([projName, lines]) => {
          if (!matchedProjects.has(projName)) {
            updated.push({
              id: crypto.randomUUID(),
              division: updated.length > 0 && updated[0].division ? updated[0].division : '기획실',
              project: projName,
              prev_progress: lines.join('\n'),
              curr_progress: '',
              remarks: '',
            });
          }
        });

        return updated;
      });
    } catch (e) {
      console.error('Failed to import Geo Daily logs', e);
      alert('Geo Daily 연동 중 오류가 발생했습니다.');
    } finally {
      setImportingDaily(false);
    }
  };

  // UI Handlers
  // UI Handlers
  const handlePrev = () => setSelectedDate((d: Date) => subWeeks(d, 1));
  const handleNext = () => setSelectedDate((d: Date) => addWeeks(d, 1));

  const updateItem = (id: string, field: keyof ReportItem, value: string) => {
    setItems((prev: ReportItem[]) => prev.map((item: ReportItem) => item.id === id ? { ...item, [field]: value } : item));
  };

  const addItem = () => {
    setItems((prev: ReportItem[]) => [...prev, {
      id: crypto.randomUUID(),
      division: '기획실',
      project: '',
      prev_progress: '',
      curr_progress: '',
      remarks: ''
    }]);
  };

  const removeItem = (id: string) => {
    setItems((prev: ReportItem[]) => prev.filter((i: ReportItem) => i.id !== id));
  };

  return (
    <main className="min-h-screen bg-neutral-50 flex flex-col items-center py-10 px-4 sm:px-8">
      {/* Header Area */}
      <div className="w-full max-w-5xl flex flex-col md:flex-row justify-between items-center mb-10 gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-neutral-900">주간 업무 보고서</h1>
          <p className="text-neutral-500 mt-1">팀 업무 진행상황 공유 및 관리</p>
        </div>

        <div className="flex items-center space-x-4 bg-white px-4 py-2 rounded-xl shadow-sm border border-neutral-200">
          <button onClick={handlePrev} className="p-2 hover:bg-neutral-100 rounded-lg text-neutral-600 transition">
            <ChevronLeft size={20} />
          </button>
          <div className="text-center min-w-[140px] cursor-pointer hover:bg-neutral-50 rounded-lg px-2 py-1 transition-colors relative group" onClick={() => setShowCalendar(!showCalendar)}>
            <div className="text-xs font-semibold text-neutral-400 uppercase tracking-widest flex items-center justify-center gap-1">
              Week of <CalendarIcon size={10} />
            </div>
            <div className="text-lg font-bold text-neutral-800 tabular-nums">
              {weekStart}
            </div>
            <div className="text-xs text-neutral-500 font-medium mt-1">
              {displayMonth}월 {displayWeek}주차
            </div>
          </div>
          <button onClick={handleNext} className="p-2 hover:bg-neutral-100 rounded-lg text-neutral-600 transition">
            <ChevronRight size={20} />
          </button>
        </div>
      </div>

      {/* Calendar Modal */}
      {showCalendar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm" onClick={() => setShowCalendar(false)}>
          <div className="bg-white rounded-2xl shadow-xl border border-neutral-200 p-6 w-[360px]" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <button onClick={() => setCalendarMonth(subMonths(calendarMonth, 1))} className="p-2 hover:bg-neutral-100 rounded-lg"><ChevronLeft size={20} /></button>
              <h3 className="font-bold text-lg">{format(calendarMonth, 'yyyy년 M월')}</h3>
              <button onClick={() => setCalendarMonth(addMonths(calendarMonth, 1))} className="p-2 hover:bg-neutral-100 rounded-lg"><ChevronRight size={20} /></button>
            </div>
            <div className="grid grid-cols-7 text-center mb-2">
              {['월', '화', '수', '목', '금', '토', '일'].map(d => (
                <div key={d} className="text-xs font-medium text-neutral-400 py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day: Date, i: number) => {
                const isSelected = isSameWeek(day, selectedDate, { weekStartsOn: 1 });
                const dayString = format(startOfWeek(day, { weekStartsOn: 1 }), 'yyyy-MM-dd');
                const hasReport = reportDates.includes(dayString);

                return (
                  <button
                    key={i}
                    onClick={() => handleDateSelect(day)}
                    className={`
                                        h-10 rounded-lg flex flex-col items-center justify-center relative transition-all
                                        ${!isSameMonth(day, calendarMonth) ? 'text-neutral-300' : 'text-neutral-700'}
                                        ${isSelected ? 'bg-neutral-900 text-white shadow-md' : 'hover:bg-neutral-100'}
                                        ${isToday(day) && !isSelected ? 'text-blue-600 font-bold' : ''}
                                    `}
                  >
                    <span className="text-sm">{format(day, 'd')}</span>
                    {hasReport && (
                      <div className={`w-1 h-1 rounded-full mt-1 ${isSelected ? 'bg-white' : 'bg-green-500'}`} />
                    )}
                  </button>
                );
              })}
            </div>
            <button onClick={() => setShowCalendar(false)} className="mt-4 w-full py-2 text-sm text-neutral-500 hover:bg-neutral-50 rounded-lg">닫기</button>
          </div>
        </div>
      )}

      {/* Main Content Card */}
      <div className="w-full max-w-5xl bg-white rounded-2xl shadow-sm border border-neutral-200 overflow-hidden min-h-[600px]">
        {/* Toolbar */}
        <div className="border-b border-neutral-100 p-4 bg-white sticky top-0 z-10 flex flex-wrap justify-between items-center gap-3 backdrop-blur-xl bg-white/80">
          <div className="flex items-center space-x-2 shrink-0">
            <span className="text-sm font-medium text-neutral-500 bg-neutral-100 px-3 py-1 rounded-full whitespace-nowrap shrink-0">
              {items.length} Projects
            </span>
            {loading && <span className="flex items-center text-sm text-neutral-400 whitespace-nowrap shrink-0"><Loader2 className="animate-spin mr-2 h-3 w-3 shrink-0" /> Loading...</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-neutral-900 hover:bg-neutral-800 text-white text-sm font-medium rounded-lg transition-all disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {saving ? <Loader2 className="animate-spin h-4 w-4 shrink-0" /> : <Save size={16} className="shrink-0" />}
              <span>저장하기</span>
            </button>
            <button
              onClick={() => handleImportGeoDaily('current')}
              disabled={importingDaily}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-all shadow-sm disabled:opacity-50 whitespace-nowrap shrink-0"
              title="Geo Daily 주간 업무 내역을 전주 진행사항(PREVIOUS WEEK) 하단에 추가합니다"
            >
              {importingDaily ? <Loader2 className="animate-spin h-4 w-4 shrink-0" /> : <FileSpreadsheet size={16} className="shrink-0" />}
              <span>Geo Daily 불러오기</span>
            </button>
            <button
              onClick={() => router.push('/reports')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-all shadow-sm whitespace-nowrap shrink-0"
              title="보고서 미리보기 및 텍스트 복사"
            >
              <Copy size={16} className="shrink-0" />
              <span>보고서 복사</span>
            </button>
            <button
              onClick={() => router.push('/projects')}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-sm font-medium rounded-lg transition-all whitespace-nowrap shrink-0"
            >
              <FolderKanban size={16} className="shrink-0" />
              <span>프로젝트 관리</span>
            </button>
            <button
              onClick={handleImportProjects}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-sm font-medium rounded-lg transition-all whitespace-nowrap shrink-0"
              title="외부 DB에서 프로젝트 가져오기"
            >
              <CloudDownload size={16} className="shrink-0" />
              <span>가져오기</span>
            </button>
            <button
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-sm font-medium rounded-lg transition-all whitespace-nowrap shrink-0"
            >
              <Download size={16} className="shrink-0" />
              <span>워드 다운로드</span>
            </button>
            <button
              onClick={handleBackup}
              className="flex items-center justify-center p-2 border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-sm font-medium rounded-lg transition-all shrink-0"
              title="DB 백업 다운로드"
            >
              <Database size={16} className="shrink-0" />
            </button>
            <button
              // hidden input trigger
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center p-2 border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-sm font-medium rounded-lg transition-all shrink-0"
              title="DB 복원"
            >
              <Upload size={16} className="shrink-0" />
            </button>
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              accept=".json"
              onChange={handleRestoreFile}
            />
          </div>
        </div>

        {/* 주간보고 메일 발송 도우미 패널 */}
        <div className="mx-6 mt-6 bg-blue-50/50 rounded-2xl p-5 border border-blue-100 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="text-sm font-bold text-blue-900 flex items-center gap-2">
              <Mail size={16} className="text-blue-600" />
              <span>주간보고 메일 발송 도우미 ({displayMonth}월 {displayWeek}주차)</span>
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-blue-600/80 font-medium">
                첨부파일명: <code className="bg-white/80 px-2 py-0.5 rounded border border-blue-100 font-mono">{docFileName}</code>
              </span>
              <button
                onClick={handleOpenErpMail}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-colors shadow-xs cursor-pointer whitespace-nowrap"
                title="클립보드에 ERP 자동입력용 데이터를 복사하고 그룹웨어 메일쓰기 창을 엽니다"
              >
                {copiedField === 'erp' ? <Check size={14} /> : <Mail size={14} />}
                <span>{copiedField === 'erp' ? '복사됨 · ERP 열림' : 'ERP 메일쓰기 열기'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* 받는사람 메일 주소 */}
            <div className="bg-white p-3 rounded-xl border border-blue-100 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold text-neutral-400 mb-0.5">받는사람 메일 주소</span>
                <input
                  type="text"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  className="w-full text-sm font-semibold text-neutral-800 bg-transparent border-0 p-0 focus:ring-0 outline-none truncate font-mono"
                />
              </div>
              <button
                onClick={() => handleCopyText(recipientEmail, 'recipient')}
                className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                {copiedField === 'recipient' ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedField === 'recipient' ? '복사됨' : '주소 복사'}</span>
              </button>
            </div>

            {/* 메일 제목 */}
            <div className="bg-white p-3 rounded-xl border border-blue-100 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold text-neutral-400 mb-0.5">메일 제목</span>
                <div className="text-sm font-bold text-neutral-900 truncate select-all">
                  {emailSubject}
                </div>
              </div>
              <button
                onClick={() => handleCopyText(emailSubject, 'subject')}
                className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                {copiedField === 'subject' ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedField === 'subject' ? '복사됨' : '제목 복사'}</span>
              </button>
            </div>
          </div>

          {/* 메일 본문 멘트 & 사유 입력 */}
          <div className="bg-white p-4 rounded-xl border border-blue-100 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-neutral-100">
              <div className="flex items-center gap-2 flex-1">
                <label className="text-xs font-bold text-neutral-600 shrink-0">사전 발송 사유 (선택):</label>
                <input
                  type="text"
                  value={earlyReason}
                  onChange={(e) => setEarlyReason(e.target.value)}
                  placeholder="예: 내일 병원 진료로 / 내일 연차 사용으로 (비워두면 기본 멘트)"
                  className="flex-1 text-xs bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1.5 text-neutral-800 focus:bg-white focus:border-blue-500 outline-none transition-all"
                />
              </div>
              <button
                onClick={() => handleCopyText(emailBody, 'body')}
                className="shrink-0 flex items-center justify-center gap-1.5 px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors shadow-xs cursor-pointer"
              >
                {copiedField === 'body' ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedField === 'body' ? '본문 복사됨' : '메일 본문 복사'}</span>
              </button>
            </div>
            <pre className="text-xs text-neutral-700 font-sans whitespace-pre-wrap leading-relaxed select-all bg-neutral-50/70 p-3 rounded-lg border border-neutral-100">
              {emailBody}
            </pre>
          </div>
        </div>

        {/* List */}
        <div className="p-6 space-y-6">
          {items.map((item: ReportItem, idx: number) => (
            <div key={item.id} className="group relative border border-neutral-200 rounded-xl p-5 hover:border-neutral-300 transition-colors bg-white">
              {/* Item Number */}
              <div className="absolute top-4 right-4 text-xs font-bold text-neutral-300">#{idx + 1}</div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {/* Meta Column */}
                <div className="md:col-span-1 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-400 uppercase mb-1">Division</label>
                    <input
                      value={item.division}
                      onChange={(e) => updateItem(item.id, 'division', e.target.value)}
                      className="w-full text-sm font-medium text-neutral-800 bg-neutral-50 border-0 rounded-md p-2 focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-all"
                      placeholder="부서명"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-400 uppercase mb-1">Project</label>
                    <select
                      value={item.project}
                      onChange={(e) => updateItem(item.id, 'project', e.target.value)}
                      className="w-full text-sm font-medium text-neutral-800 bg-neutral-50 border-0 rounded-md p-2 focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-all appearance-none"
                    >
                      <option value="">프로젝트 선택</option>
                      {availableProjects.map((p: { id: string, name: string }) => (
                        <option key={p.id} value={p.name}>{p.name}</option>
                      ))}
                      {/* Maintain legacy or custom values not in the list */}
                      {item.project && !availableProjects.find((p: { id: string, name: string }) => p.name === item.project) && (
                        <option value={item.project}>{item.project}</option>
                      )}
                    </select>
                  </div>
                </div>

                {/* Progress Column */}
                <div className="md:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-400 uppercase mb-1">Previous Week</label>
                    <textarea
                      value={item.prev_progress}
                      onChange={(e) => updateItem(item.id, 'prev_progress', e.target.value)}
                      className="w-full h-32 text-sm text-neutral-600 bg-neutral-50 border-0 rounded-md p-3 focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-all resize-none leading-relaxed"
                      placeholder="- 지난주 진행사항"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-400 uppercase mb-1">This Week</label>
                    <textarea
                      value={item.curr_progress}
                      onChange={(e) => updateItem(item.id, 'curr_progress', e.target.value)}
                      className="w-full h-32 text-sm text-neutral-600 bg-neutral-50 border-0 rounded-md p-3 focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-all resize-none leading-relaxed"
                      placeholder="- 이번주 진행사항"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-neutral-400 uppercase mb-1">Remarks</label>
                    <input
                      value={item.remarks}
                      onChange={(e) => updateItem(item.id, 'remarks', e.target.value)}
                      className="w-full text-xs text-neutral-500 bg-transparent border-b border-neutral-100 focus:border-neutral-300 focus:ring-0 px-0 py-1 transition-colors hover:border-neutral-200"
                      placeholder="비고..."
                    />
                  </div>
                </div>
              </div>

              {/* Delete Action (Hidden by default, shown on group hover) */}
              <button
                onClick={() => removeItem(item.id)}
                className="absolute -right-2 -top-2 bg-white text-red-400 hover:text-red-500 p-1 rounded-full shadow-sm border border-neutral-200 opacity-0 group-hover:opacity-100 transition-all hover:scale-110"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
          ))}

          {/* Empty State */}
          <button
            onClick={addItem}
            className="w-full py-8 border-2 border-dashed border-neutral-200 rounded-xl flex flex-col items-center justify-center text-neutral-400 hover:border-neutral-300 hover:text-neutral-500 hover:bg-neutral-50 transition-all group"
          >
            <div className="bg-white p-3 rounded-full shadow-sm mb-2 group-hover:scale-110 transition-transform">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            </div>
            <span className="font-medium text-sm">새로운 항목 추가</span>
          </button>
        </div>
      </div>
    </main>
  );
}
