import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { Calendar, ChevronLeft, ChevronRight, ExternalLink, Loader2, ArrowLeft } from 'lucide-react';
import NotificationBell from '../components/NotificationBell';

export default function CalendarPage() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [error, setError] = useState(null);

  const fetchUserDataAndTasks = useCallback(async () => {
    try {
      const userData = await api.getMe();
      setUser(userData);
      const list = await api.getTasks();
      setTasks(list || []);
    } catch (e) {
      console.error(e);
      if (e.message === 'Unauthorized') {
        navigate('/');
      } else {
        setError('Failed to sync operations. Please check connection and refresh.');
      }
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    fetchUserDataAndTasks();
  }, [fetchUserDataAndTasks]);

  const handleLogout = () => {
    localStorage.removeItem('sotera_onboarded');
    window.location.href = api.logoutUrl;
  };

  // Month navigation helpers
  const prevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const setToday = () => {
    const today = new Date();
    setCurrentDate(today);
    setSelectedDate(today);
  };

  // Calendar Math
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Days in month calculation
  const firstDayIndex = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const prevTotalDays = new Date(year, month, 0).getDate();

  const prevMonthDays = [];
  for (let i = firstDayIndex - 1; i >= 0; i--) {
    prevMonthDays.push({
      date: new Date(year, month - 1, prevTotalDays - i),
      isCurrentMonth: false
    });
  }

  const currentMonthDays = [];
  for (let i = 1; i <= totalDays; i++) {
    currentMonthDays.push({
      date: new Date(year, month, i),
      isCurrentMonth: true
    });
  }

  const nextMonthDays = [];
  const totalCells = 42; // 6 rows * 7 columns
  const remainingCells = totalCells - (prevMonthDays.length + currentMonthDays.length);
  for (let i = 1; i <= remainingCells; i++) {
    nextMonthDays.push({
      date: new Date(year, month + 1, i),
      isCurrentMonth: false
    });
  }

  const calendarDays = [...prevMonthDays, ...currentMonthDays, ...nextMonthDays];

  // Fetch tasks matching specific date
  const getTasksForDay = (date) => {
    return tasks.filter(t => {
      if (!t.deadline) return false;
      const taskDate = new Date(t.deadline);
      return taskDate.getFullYear() === date.getFullYear() &&
             taskDate.getMonth() === date.getMonth() &&
             taskDate.getDate() === date.getDate();
    });
  };

  const selectedDateTasks = getTasksForDay(selectedDate);
  
  // Gmail-locked Calendar URL
  const googleCalendarUrl = user?.email
    ? `https://calendar.google.com/calendar?authuser=${user.email}`
    : 'https://calendar.google.com';

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D0D0D] flex flex-col justify-center items-center gap-4">
        <Loader2 className="w-10 h-10 text-[#FF453A] animate-spin" />
        <p className="font-mono text-xs text-[#FF453A] uppercase tracking-[0.2em] animate-pulse">
          Syncing Star charts...
        </p>
      </div>
    );
  }

  return (
    <div className="dashboard-layout bg-[#0D0D0D] animate-fadeIn">
      {/* Side Navigation Bar */}
      <nav className="hidden md:flex w-64 flex-shrink-0 h-screen sticky top-0 flex flex-col py-6 glass-panel z-40 border-r border-white/10 rounded-r-2xl">
        <div className="px-6 mb-8">
          <h1 className="font-display text-3xl font-black text-white tracking-tighter italic">SOTERA</h1>
          <p className="font-mono text-[9px] text-[#FF453A] uppercase tracking-[0.3em] mt-1 opacity-80">COMMANDER_TERMINAL</p>
        </div>

        <div className="flex flex-col gap-1 flex-grow">
          <Link to="/dashboard" className="flex items-center gap-4 text-[#94a3b8] px-6 py-3 hover:bg-white/5 hover:text-white transition-all font-mono text-xs tracking-wider">
            <span className="material-symbols-outlined">dashboard</span>
            DASHBOARD
          </Link>
          <Link to="/calendar" className="flex items-center gap-4 text-white bg-white/5 border-l-4 border-[#FF453A] px-6 py-3 transition-all font-mono text-xs tracking-wider font-bold">
            <span className="material-symbols-outlined text-[#FF453A]">calendar_today</span>
            CALENDAR
          </Link>
          <Link to="/settings" className="flex items-center gap-4 text-[#94a3b8] px-6 py-3 hover:bg-white/5 hover:text-white transition-all font-mono text-xs tracking-wider">
            <span className="material-symbols-outlined">settings</span>
            SETTINGS
          </Link>
        </div>

        <div className="px-6 mt-auto pb-8">
          <Link 
            to="/dashboard" 
            className="w-full bg-white/5 text-[#94a3b8] hover:text-white py-4 rounded-xl font-black font-mono text-xs flex items-center justify-center gap-2 hover:bg-white/10 transition-all border border-white/10 uppercase tracking-widest text-center"
          >
            <span className="material-symbols-outlined text-sm">arrow_back</span>
            Back to core
          </Link>
        </div>
      </nav>

      {/* Main Canvas */}
      <main className="flex-grow min-h-screen flex flex-col relative bg-[#0D0D0D]">
        {/* Header */}
        <header className="h-16 flex justify-between items-center px-6 md:px-12 border-b border-white/10 glass-panel z-30 sticky top-0">
          <div className="flex items-center gap-3">
            <Link to="/dashboard" className="p-2 rounded-lg hover:bg-white/5 text-[#94a3b8] hover:text-white transition-all mr-2">
              <span className="material-symbols-outlined text-xl">arrow_back</span>
            </Link>
            <span className="font-mono text-xs text-[#94a3b8] uppercase tracking-widest">Tactical Schedule</span>
          </div>

          <div className="flex items-center gap-4">
            <NotificationBell />
            <div className="hidden md:flex items-center gap-3 border-l border-white/10 pl-4">
              <div className="flex flex-col text-right font-mono text-[10px] tracking-wide">
                <span className="text-white font-bold">{user?.displayName || 'Developer'}</span>
                <span className="text-gray-500 mt-1">{user?.email}</span>
              </div>
              <div className="w-8 h-8 rounded-full border border-white/20 overflow-hidden grayscale hover:grayscale-0 transition-all cursor-pointer">
                <img alt="Profile" className="w-full h-full object-cover" src="https://lh3.googleusercontent.com/aida-public/AB6AXuArY0quddWGUfmAcrVTffEwp6FXxXiE9N5o_suIIbfZuiR7NOvLAiCwJslBwcvM88Ygvhhj0j3MS4lVSKyaXaUzzQhiP4c43qdp9UXgFSIKfP2DKTpZ0CGxeAyeMVYAfeCnEm7VVSRycl5vhkXrsJ4xc1CR3ms6EywhyTWoiqk_LIRygxhPK9y4-hFXgpB0pfB6VeodPyee5DqaVAXSZoC0M0AsAM563vTkC2rkKTbOcbXVzWIwzspMbTxKNPo4uqnQpnTtPw7HCtw" />
              </div>
            </div>

            <button 
              onClick={handleLogout}
              className="p-2 rounded-lg hover:bg-white/5 text-gray-400 hover:text-white transition-all"
              title="Log out"
            >
              <span className="material-symbols-outlined">logout</span>
            </button>
          </div>
        </header>

        {/* Dashboard Grid Content */}
        <section className="flex-grow p-4 md:p-10 overflow-y-auto bg-[#0D0D0D]">
          
          {error && (
            <div className="bg-red-950 border border-red-800 text-red-300 px-4 py-3 rounded-lg mb-6 text-xs flex justify-between items-center font-mono">
              <span>{error}</span>
              <button onClick={() => setError(null)} className="text-red-400 font-bold hover:text-white transition-colors">✕</button>
            </div>
          )}

          {/* Heading and Action Area */}
          <div className="flex flex-col xl:flex-row justify-between items-start xl:items-end mb-10 gap-6">
            <div>
              <h2 className="font-display text-4xl md:text-5xl font-black text-white tracking-tighter uppercase italic leading-none">
                Tactical<br />
                <span className="text-outline">Schedule</span>
              </h2>
              <div className="flex items-center gap-4 mt-4">
                <div className="w-16 h-[2px] bg-[#FF453A]"></div>
                <p className="text-[#FF453A] uppercase text-[9px] font-mono tracking-widest font-bold">
                  Survival path calendar visualization
                </p>
              </div>
            </div>

            {/* External Google Calendar Lock Button */}
            <a 
              href={googleCalendarUrl}
              target="_blank" 
              rel="noreferrer"
              className="flex items-center gap-2 bg-[#FF453A]/10 hover:bg-[#FF453A]/20 border border-[#FF453A]/30 text-white font-mono text-[9px] tracking-widest font-bold px-4 py-3 rounded-xl transition-all shadow-md group"
            >
              <span className="material-symbols-outlined text-sm text-[#FF453A]">calendar_today</span>
              SYNC GOOGLE CALENDAR
              <ExternalLink className="w-3.5 h-3.5 text-[#FF453A] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </a>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-4 gap-8">
            {/* Left Col (3 columns): Calendar Grid */}
            <div className="xl:col-span-3 flex flex-col gap-4">
              
              {/* Calendar Controls header */}
              <div className="flex justify-between items-center bg-white/3 border border-white/5 rounded-2xl p-4 glass-panel">
                <div className="flex items-center gap-4">
                  <h3 className="font-display text-lg font-bold text-white uppercase tracking-tight italic">
                    {monthNames[month]} {year}
                  </h3>
                  <button 
                    onClick={setToday}
                    className="font-mono text-[8px] tracking-widest font-bold bg-white/5 border border-white/10 hover:bg-[#FF453A] hover:border-[#FF453A] text-white px-3 py-1.5 rounded transition-all uppercase"
                  >
                    Today
                  </button>
                </div>
                
                <div className="flex items-center gap-1.5">
                  <button 
                    onClick={prevMonth}
                    className="p-2 rounded bg-white/5 hover:bg-white/10 border border-white/5 text-gray-400 hover:text-white transition-all"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={nextMonth}
                    className="p-2 rounded bg-white/5 hover:bg-white/10 border border-white/5 text-gray-400 hover:text-white transition-all"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Real Calendar Grid layout */}
              <div className="glass-panel border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
                
                {/* Weekday Labels */}
                <div className="grid grid-cols-7 border-b border-white/10 bg-white/3 text-center py-3 font-mono text-[9px] tracking-widest uppercase font-black text-gray-400">
                  {daysOfWeek.map((day) => (
                    <div key={day} className={day === 'Sun' || day === 'Sat' ? 'text-gray-500' : ''}>
                      {day}
                    </div>
                  ))}
                </div>

                {/* Days Grid Cells */}
                <div className="grid grid-cols-7 bg-[#0E0E0E]">
                  {calendarDays.map(({ date, isCurrentMonth }, idx) => {
                    const dayTasks = getTasksForDay(date);
                    const isSelected = selectedDate.toDateString() === date.toDateString();
                    const isToday = new Date().toDateString() === date.toDateString();
                    
                    return (
                      <div 
                        key={idx}
                        onClick={() => setSelectedDate(date)}
                        className={`min-h-[100px] border-r border-b border-white/5 p-2 flex flex-col justify-between transition-all cursor-pointer relative group ${
                          isCurrentMonth ? 'hover:bg-white/2' : 'bg-black/30 opacity-30 hover:opacity-40'
                        } ${
                          isSelected ? 'bg-white/3 ring-1 ring-[#FF453A]/40 border-b-[#FF453A]/30 border-r-[#FF453A]/30' : ''
                        }`}
                      >
                        {/* Day indicator */}
                        <div className="flex justify-between items-start">
                          <span className={`font-mono text-xs font-bold ${
                            isToday 
                              ? 'bg-[#FF453A] text-white w-5 h-5 rounded-full flex items-center justify-center text-[10px]' 
                              : 'text-gray-400'
                          }`}>
                            {date.getDate()}
                          </span>
                          
                          {/* Dot indicator for day with critical tasks */}
                          {dayTasks.some(t => t.priority === 'CRITICAL' && t.status !== 'DONE') && (
                            <span className="w-1.5 h-1.5 bg-[#FF453A] rounded-full panic-pulse" />
                          )}
                        </div>

                        {/* Task List container inside grid cell */}
                        <div className="flex flex-col gap-1 mt-2 overflow-hidden max-h-[60px]">
                          {dayTasks.slice(0, 2).map((t) => {
                            const isCrit = t.priority === 'CRITICAL';
                            const isH = t.priority === 'HIGH';
                            const isDone = t.status === 'DONE';
                            
                            const colorClass = isDone 
                              ? 'bg-white/5 text-gray-500 border-white/5 line-through' 
                              : isCrit 
                                ? 'bg-[#FF453A]/10 text-[#FF453A] border-[#FF453A]/20' 
                                : isH 
                                  ? 'bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/20' 
                                  : 'bg-blue-500/10 text-blue-400 border-blue-500/20';

                            return (
                              <div 
                                key={t.id}
                                className={`text-[8px] font-mono truncate px-1.5 py-0.5 rounded border ${colorClass} tracking-wide uppercase font-bold`}
                                title={t.title}
                              >
                                {t.title}
                              </div>
                            );
                          })}

                          {dayTasks.length > 2 && (
                            <div className="text-[7px] font-mono text-gray-500 text-center font-bold tracking-widest">
                              +{dayTasks.length - 2} MORE
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>

            {/* Right Col (1 column): Daily Agenda Panel */}
            <div className="flex flex-col gap-4">
              
              <div className="glass-panel p-6 border-white/10 min-h-[400px] flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-tight text-white mb-1.5 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#FF453A] text-base">emergency</span>
                    Sector Agenda
                  </h3>
                  <p className="text-[9px] text-gray-500 font-mono uppercase tracking-wider mb-6">
                    {selectedDate.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                  </p>

                  <div className="flex flex-col gap-4 overflow-y-auto max-h-[350px] pr-1">
                    {selectedDateTasks.length === 0 ? (
                      <div className="text-center py-12 flex flex-col items-center gap-4">
                        <span className="material-symbols-outlined text-gray-600 text-3xl">task</span>
                        <p className="text-[10px] font-mono tracking-widest text-gray-500 uppercase leading-relaxed max-w-[180px]">
                          No active survival paths for this date node.
                        </p>
                      </div>
                    ) : (
                      selectedDateTasks.map((t) => (
                        <Link 
                          key={t.id}
                          to={`/task/${t.id}`}
                          className={`p-4 rounded-xl border flex flex-col gap-2 transition-all bg-white/2 hover:bg-white/5 ${
                            t.status === 'DONE' 
                              ? 'border-white/5 opacity-55' 
                              : t.priority === 'CRITICAL' 
                                ? 'border-[#FF453A]/30 shadow-[0_0_10px_rgba(255,69,58,0.05)]' 
                                : 'border-white/10'
                          }`}
                        >
                          <div className="flex justify-between items-start">
                            <span className={`px-1.5 py-0.5 border font-mono text-[7px] uppercase tracking-wider rounded font-bold ${
                              t.status === 'DONE' 
                                ? 'bg-transparent text-gray-500 border-white/5' 
                                : t.priority === 'CRITICAL' 
                                  ? 'bg-[#FF453A]/20 text-[#FF453A] border-[#FF453A]/30' 
                                  : t.priority === 'HIGH' 
                                    ? 'bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/30' 
                                    : 'bg-blue-500/20 text-blue-400 border-blue-500/30'
                            }`}>
                              {t.status === 'DONE' ? 'DONE' : t.priority}
                            </span>
                            <span className="text-[8px] font-mono text-gray-500">
                              {new Date(t.deadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>

                          <h4 className={`text-xs font-bold text-white truncate ${t.status === 'DONE' ? 'line-through text-gray-500' : ''}`}>
                            {t.title}
                          </h4>
                          {t.description && (
                            <p className="text-[10px] text-gray-400 line-clamp-2 leading-relaxed">
                              {t.description}
                            </p>
                          )}
                        </Link>
                      ))
                    )}
                  </div>
                </div>

                <div className="border-t border-white/5 pt-4 mt-6 flex flex-col gap-2">
                  <div className="flex justify-between text-[9px] font-mono text-gray-500">
                    <span>SECTOR STATUS</span>
                    <span className="text-[#FF453A] font-bold">READY</span>
                  </div>
                  <div className="h-1 bg-white/5 rounded-full overflow-hidden relative border border-white/5">
                    <div className="h-full bg-[#FF453A] w-[70%]" />
                  </div>
                </div>
              </div>

            </div>
          </div>
        </section>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 h-16 bg-[#0D0D0D]/95 backdrop-blur-md border-t border-white/10 z-40 flex justify-around items-center md:hidden px-4 shadow-[0_-10px_20px_rgba(0,0,0,0.5)]">
        <Link to="/dashboard" className="flex flex-col items-center gap-1 text-[#94a3b8] hover:text-white transition-all">
          <span className="material-symbols-outlined text-lg">dashboard</span>
          <span className="text-[8px] font-mono tracking-widest uppercase">Core</span>
        </Link>
        <Link to="/calendar" className="flex flex-col items-center gap-1 text-[#14B8A6] transition-all">
          <span className="material-symbols-outlined text-lg">calendar_today</span>
          <span className="text-[8px] font-mono tracking-widest uppercase">Cal</span>
        </Link>
        <Link to="/panic" className="flex flex-col items-center gap-1 text-[#FF453A] animate-pulse">
          <span className="material-symbols-outlined text-lg">emergency</span>
          <span className="text-[8px] font-mono tracking-widest uppercase font-bold">Panic</span>
        </Link>
        <Link to="/settings" className="flex flex-col items-center gap-1 text-[#94a3b8] hover:text-white transition-all">
          <span className="material-symbols-outlined text-lg">settings</span>
          <span className="text-[8px] font-mono tracking-widest uppercase">Set</span>
        </Link>
        <button onClick={handleLogout} className="flex flex-col items-center gap-1 text-[#94a3b8] hover:text-white transition-all bg-transparent border-0 p-0 cursor-pointer">
          <span className="material-symbols-outlined text-lg">logout</span>
          <span className="text-[8px] font-mono tracking-widest uppercase">Exit</span>
        </button>
      </nav>
    </div>
  );
}
