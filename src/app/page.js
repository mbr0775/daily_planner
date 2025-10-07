'use client';

import { useState, useEffect } from 'react';
import { supabase } from './lib/supabaseClient';

export default function Home() {
  const [tasks, setTasks] = useState([]);
  const [deletedIds, setDeletedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [analytics, setAnalytics] = useState([]);

  // Load tasks from Supabase on mount
  useEffect(() => {
    loadTasks();
  }, []);

  const loadTasks = async () => {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayISO = today.toISOString();
      
      const { data, error } = await supabase
        .from('schedules')
        .select('*')
        .gte('created_at', todayISO)
        .order('time_from', { ascending: true });

      if (error) {
        console.error('Supabase error:', error);
        throw error;
      }

      if (data && data.length > 0) {
        setTasks(data.map(task => ({
          id: task.id,
          timeFrom: task.time_from || '',
          timeTo: task.time_to || '',
          topic: task.topic || '',
          completed: task.completed || false,
          status: task.status || 'pending'
        })));
      } else {
        setTasks([
          { id: `temp_${Date.now()}`, timeFrom: '', timeTo: '', topic: '', completed: false, status: 'pending' }
        ]);
      }
    } catch (error) {
      console.error('Error loading tasks:', error);
      alert(`Error loading tasks: ${error.message}`);
      setTasks([
        { id: `temp_${Date.now()}`, timeFrom: '', timeTo: '', topic: '', completed: false, status: 'pending' }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const loadAnalytics = async () => {
    try {
      const { data, error } = await supabase
        .from('schedules')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Group by date
      const groupedByDate = data.reduce((acc, task) => {
        const date = new Date(task.created_at).toISOString().split('T')[0];
        if (!acc[date]) {
          acc[date] = [];
        }
        acc[date].push(task);
        return acc;
      }, {});

      // Calculate statistics for each day
      const stats = Object.entries(groupedByDate).map(([date, tasks]) => {
        const total = tasks.length;
        const completed = tasks.filter(t => t.status === 'completed').length;
        const inProgress = tasks.filter(t => t.status === 'in-progress').length;
        const pending = tasks.filter(t => t.status === 'pending').length;
        const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

        return {
          date,
          total,
          completed,
          inProgress,
          pending,
          completionRate,
          tasks
        };
      });

      setAnalytics(stats);
    } catch (error) {
      console.error('Error loading analytics:', error);
    }
  };

  const addRow = () => {
    setTasks([...tasks, { 
      id: `temp_${Date.now()}_${Math.random()}`, 
      timeFrom: '', 
      timeTo: '', 
      topic: '', 
      completed: false, 
      status: 'pending' 
    }]);
  };

  const deleteRow = (id) => {
    const task = tasks.find(t => t.id === id);
    if (task && typeof task.id === 'string' && !task.id.startsWith('temp_')) {
      setDeletedIds(d => [...d, task.id]);
    }
    setTasks(tasks.filter(task => task.id !== id));
  };

  const updateTask = (id, field, value) => {
    setTasks(tasks.map(task => 
      task.id === id ? { ...task, [field]: value } : task
    ));
  };

  const toggleComplete = (id) => {
    const task = tasks.find(t => t.id === id);
    if (task) {
      updateTask(id, 'completed', !task.completed);
    }
  };

  const updateStatus = (id, status) => {
    updateTask(id, 'status', status);
  };

  const saveSchedule = async () => {
    try {
      console.log('Starting save...');
      
      // Delete removed tasks
      for (const id of deletedIds) {
        console.log('Deleting task:', id);
        const { error } = await supabase
          .from('schedules')
          .delete()
          .eq('id', id);
        if (error) {
          console.error('Delete error:', error);
          throw error;
        }
      }

      // Insert new tasks (IDs starting with 'temp_')
      const newTasks = tasks.filter(t => typeof t.id === 'string' && t.id.startsWith('temp_'));
      if (newTasks.length > 0) {
        console.log('Inserting new tasks:', newTasks);
        const inserts = newTasks.map(t => ({
          time_from: t.timeFrom,
          time_to: t.timeTo,
          topic: t.topic,
          completed: t.completed,
          status: t.status
        }));
        const { data, error } = await supabase
          .from('schedules')
          .insert(inserts)
          .select();
        
        if (error) {
          console.error('Insert error:', error);
          throw error;
        }

        console.log('Insert response:', data);

        // Update local tasks with new IDs from database
        let newTaskIndex = 0;
        setTasks(tasks.map(t => {
          if (typeof t.id === 'string' && t.id.startsWith('temp_')) {
            const newData = data[newTaskIndex++];
            return {
              ...t,
              id: newData.id,
              timeFrom: newData.time_from,
              timeTo: newData.time_to,
              topic: newData.topic,
              completed: newData.completed,
              status: newData.status
            };
          }
          return t;
        }));
      }

      // Update existing tasks (non-temp IDs)
      const existingTasks = tasks.filter(t => typeof t.id === 'string' && !t.id.startsWith('temp_'));
      for (const t of existingTasks) {
        console.log('Updating task:', t.id);
        const { error } = await supabase
          .from('schedules')
          .update({
            time_from: t.timeFrom,
            time_to: t.timeTo,
            topic: t.topic,
            completed: t.completed,
            status: t.status
          })
          .eq('id', t.id);
        
        if (error) {
          console.error('Update error:', error);
          throw error;
        }
      }

      setDeletedIds([]);
      alert('Schedule saved successfully!');
      console.log('Save complete!');
    } catch (error) {
      console.error('Error saving schedule:', error);
      alert(`Failed to save schedule: ${error.message}`);
    }
  };

  const exportToPDF = () => {
    window.print();
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed':
        return 'bg-green-600 text-white';
      case 'in-progress':
        return 'bg-yellow-600 text-white';
      case 'pending':
        return 'bg-gray-600 text-white';
      default:
        return 'bg-gray-600 text-white';
    }
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      weekday: 'short', 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
        <div className="text-lg font-light">Loading your schedule...</div>
      </div>
    );
  }

  if (showAnalytics) {
    return (
      <div className="min-h-screen bg-black text-white p-4">
        <header className="text-center mb-8">
          <h1 className="text-4xl md:text-6xl font-black mb-2 tracking-tight">Analytics</h1>
          <p className="text-gray-400 text-base md:text-xl font-light tracking-wide">Track your productivity</p>
        </header>

        <div className="max-w-7xl mx-auto mb-8">
          <button
            onClick={() => {
              setShowAnalytics(false);
            }}
            className="bg-white text-black px-4 py-2 rounded-full font-semibold hover:bg-gray-200 transition-colors mb-6 text-sm"
          >
            ← Back
          </button>

          {analytics.length === 0 ? (
            <div className="text-center text-gray-400 py-12">
              <p className="text-lg">No analytics data available yet.</p>
              <p className="text-sm mt-2">Start planning your day to see insights!</p>
            </div>
          ) : (
            <div className="space-y-4">
              {analytics.map((day) => (
                <div key={day.date} className="bg-zinc-900 rounded-lg p-4">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h2 className="text-lg md:text-2xl font-bold mb-1">{formatDate(day.date)}</h2>
                      <p className="text-gray-400 text-xs md:text-sm">
                        {day.total} tasks • {day.completionRate}%
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl md:text-3xl font-black text-green-500">{day.completionRate}%</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mb-4">
                    <div className="bg-green-600/20 border border-green-600 rounded-lg p-2">
                      <div className="text-green-400 text-xs uppercase tracking-wider mb-1">Done</div>
                      <div className="text-xl font-bold">{day.completed}</div>
                    </div>
                    <div className="bg-yellow-600/20 border border-yellow-600 rounded-lg p-2">
                      <div className="text-yellow-400 text-xs uppercase tracking-wider mb-1">Active</div>
                      <div className="text-xl font-bold">{day.inProgress}</div>
                    </div>
                    <div className="bg-gray-600/20 border border-gray-600 rounded-lg p-2">
                      <div className="text-gray-400 text-xs uppercase tracking-wider mb-1">Todo</div>
                      <div className="text-xl font-bold">{day.pending}</div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Tasks:</h3>
                    {day.tasks.map((task) => (
                      <div key={task.id} className="bg-zinc-800 rounded-lg p-3">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <span className="text-xs text-gray-400 whitespace-nowrap">{task.time_from} - {task.time_to}</span>
                          <span className={`px-2 py-1 rounded-full text-xs font-semibold ${getStatusColor(task.status)}`}>
                            {task.status}
                          </span>
                        </div>
                        <div className="text-sm text-white">{task.topic || 'Untitled'}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white p-4">
      <style>{`
        input[type="time"]::-webkit-calendar-picker-indicator {
          filter: invert(1);
        }
      `}</style>
      <header className="text-center mb-8">
        <h1 className="text-4xl md:text-6xl font-black mb-2 tracking-tight">Daily Schedule</h1>
        <p className="text-gray-400 text-base md:text-xl font-light tracking-wide">Organize your day</p>
      </header>

      <div className="max-w-7xl mx-auto mb-6">
        <div className="bg-zinc-900 rounded-lg p-3 md:p-6">
          {/* Desktop Header - Hidden on mobile */}
          <div className="hidden md:grid grid-cols-[auto_1fr_1fr_2fr_auto_auto] gap-4 mb-4 pb-4 border-b border-zinc-700">
            <div className="w-8"></div>
            <div className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Time From</div>
            <div className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Time To</div>
            <div className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Topics</div>
            <div className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Status</div>
            <div className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Actions</div>
          </div>

          {tasks.map((task) => (
            <div key={task.id}>
              {/* Mobile Layout */}
              <div className="md:hidden bg-zinc-800 rounded-lg p-3 mb-3">
                <div className="flex items-start justify-between mb-3">
                  <button
                    onClick={() => toggleComplete(task.id)}
                    className={`w-6 h-6 rounded border-2 flex items-center justify-center transition-colors flex-shrink-0 ${
                      task.completed 
                        ? 'bg-green-600 border-green-600' 
                        : 'border-gray-600 hover:border-gray-400'
                    }`}
                  >
                    {task.completed && (
                      <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>
                  <button
                    onClick={() => deleteRow(task.id)}
                    className="text-gray-400 hover:text-red-500 transition-colors p-1"
                    title="Delete task"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>

                <div className="flex gap-2 mb-3">
                  <input
                    type="time"
                    value={task.timeFrom}
                    onChange={(e) => updateTask(task.id, 'timeFrom', e.target.value)}
                    onFocus={(e) => e.target.select()}
                    className="flex-1 bg-zinc-700 border border-zinc-600 rounded-lg px-3 py-2 text-white text-sm font-medium focus:outline-none focus:border-zinc-500"
                  />
                  <input
                    type="time"
                    value={task.timeTo}
                    onChange={(e) => updateTask(task.id, 'timeTo', e.target.value)}
                    onFocus={(e) => e.target.select()}
                    className="flex-1 bg-zinc-700 border border-zinc-600 rounded-lg px-3 py-2 text-white text-sm font-medium focus:outline-none focus:border-zinc-500"
                  />
                </div>

                <input
                  type="text"
                  value={task.topic}
                  onChange={(e) => updateTask(task.id, 'topic', e.target.value)}
                  placeholder="Enter task or topic..."
                  className="w-full bg-zinc-700 border border-zinc-600 rounded-lg px-3 py-2 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-zinc-500 mb-3"
                />

                <select
                  value={task.status}
                  onChange={(e) => updateStatus(task.id, e.target.value)}
                  className={`w-full ${getStatusColor(task.status)} rounded-lg px-3 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-zinc-500`}
                >
                  <option value="pending">Pending</option>
                  <option value="in-progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>

              {/* Desktop Layout */}
              <div className="hidden md:grid grid-cols-[auto_1fr_1fr_2fr_auto_auto] gap-4 mb-4 items-center">
                <button
                  onClick={() => toggleComplete(task.id)}
                  className={`w-6 h-6 rounded border-2 flex items-center justify-center transition-colors ${
                    task.completed 
                      ? 'bg-green-600 border-green-600' 
                      : 'border-gray-600 hover:border-gray-400'
                  }`}
                >
                  {task.completed && (
                    <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>

                <input
                  type="time"
                  value={task.timeFrom}
                  onChange={(e) => updateTask(task.id, 'timeFrom', e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-white font-medium focus:outline-none focus:border-zinc-500"
                />

                <input
                  type="time"
                  value={task.timeTo}
                  onChange={(e) => updateTask(task.id, 'timeTo', e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-white font-medium focus:outline-none focus:border-zinc-500"
                />

                <input
                  type="text"
                  value={task.topic}
                  onChange={(e) => updateTask(task.id, 'topic', e.target.value)}
                  placeholder="Enter task or topic..."
                  className="bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-zinc-500"
                />

                <select
                  value={task.status}
                  onChange={(e) => updateStatus(task.id, e.target.value)}
                  className={`${getStatusColor(task.status)} rounded-lg px-3 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-zinc-500`}
                >
                  <option value="pending">Pending</option>
                  <option value="in-progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => deleteRow(task.id)}
                    className="text-gray-400 hover:text-red-500 transition-colors p-2"
                    title="Delete task"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row flex-wrap gap-3 justify-center mb-6">
        <button
          onClick={addRow}
          className="bg-white text-black px-6 py-3 rounded-full font-semibold hover:bg-gray-200 transition-colors flex items-center justify-center gap-2 text-sm"
        >
          <span className="text-lg">+</span>
          Add Row
        </button>
        <button
          onClick={saveSchedule}
          className="bg-white text-black px-6 py-3 rounded-full font-semibold hover:bg-gray-200 transition-colors text-sm"
        >
          Save Schedule
        </button>
        <button
          onClick={() => {
            loadAnalytics();
            setShowAnalytics(true);
          }}
          className="bg-purple-600 text-white px-6 py-3 rounded-full font-semibold hover:bg-purple-700 transition-colors text-sm"
        >
          📊 Analytics
        </button>
        <button
          onClick={exportToPDF}
          className="bg-transparent border-2 border-white text-white px-6 py-3 rounded-full font-semibold hover:bg-white hover:text-black transition-colors text-sm"
        >
          Export PDF
        </button>
      </div>

      <p className="text-center text-gray-500 text-xs font-light tracking-wide px-4">
        Click Save Schedule to persist changes to Supabase
      </p>
    </div>
  );
}