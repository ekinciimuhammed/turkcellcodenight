import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer, LineChart, Line
} from 'recharts';
import { Shield, AlertTriangle, Activity, Users, FileText, Smartphone } from 'lucide-react';
import StatCard from '../components/StatCard';

const AdminDashboard = () => {
    const [stats, setStats] = useState({ users: 0, events: 0, rules: 0, fraudCases: 0, decisions: 0 });
    const [decisions, setDecisions] = useState([]);
    const [users, setUsers] = useState([]);
    const [events, setEvents] = useState([]);
    const [fraudCases, setFraudCases] = useState([]);
    const [loading, setLoading] = useState(true);

    const fetchData = async () => {
        try {
            const [statsRes, decisionsRes, usersRes, eventsRes] = await Promise.all([
                fetch('http://localhost:3005/api/stats', { cache: 'no-store' }),
                fetch('http://localhost:3005/api/decisions', { cache: 'no-store' }),
                fetch('http://localhost:3005/api/users', { cache: 'no-store' }),
                fetch('http://localhost:3005/api/events', { cache: 'no-store' })
            ]);


            const statsData = await statsRes.json();
            const decisionsData = await decisionsRes.json();
            const usersData = await usersRes.json();
            const eventsData = await eventsRes.json();
            const fraudCasesRes = await fetch('http://localhost:3005/api/fraud-cases', { cache: 'no-store' });
            const fraudCasesData = await fraudCasesRes.json();

            // Sort by timestamp descending (newest first)
            decisionsData.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
            eventsData.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

            // Unique Decisions (One per user)
            const uniqueDecisions = [];
            const seenUsers = new Set();
            for (const d of decisionsData) {
                if (!seenUsers.has(d.user_id)) {
                    uniqueDecisions.push(d);
                    seenUsers.add(d.user_id);
                }
            }

            // Sort Fraud Cases by Priority
            const priorityOrder = { 'CRITICAL': 4, 'HIGH': 3, 'MEDIUM': 2, 'LOW': 1 };
            fraudCasesData.sort((a, b) => {
                const pA = priorityOrder[a.priority] || 0;
                const pB = priorityOrder[b.priority] || 0;
                if (pA !== pB) return pB - pA; // Descending priority
                return new Date(b.opened_at) - new Date(a.opened_at); // Newest first
            });

            setStats(statsData);
            setDecisions(uniqueDecisions.slice(0, 50));
            setUsers(usersData);
            setEvents(eventsData.slice(0, 100));
            setFraudCases(fraudCasesData);
            setLoading(false);
        } catch (err) {
            console.error("Error fetching dashboard data", err);
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 1000);
        return () => clearInterval(interval);
    }, []);

    // Prepare data for charts
    const riskDistribution = users.reduce((acc, user) => {
        const level = user.risk_level || 'NONE';
        acc[level] = (acc[level] || 0) + 1;
        return acc;
    }, {});

    const chartData = [
        { name: 'High', count: riskDistribution['HIGH'] || 0, fill: '#ef4444' },
        { name: 'Medium', count: riskDistribution['MEDIUM'] || 0, fill: '#f59e0b' },
        { name: 'Low', count: riskDistribution['LOW'] || 0, fill: '#3b82f6' },
        { name: 'Safe', count: riskDistribution['NONE'] || 0, fill: '#10b981' },
    ];
    const handleExportCSV = () => {
        if (!decisions.length) return;

        const headers = ["Decision ID", "Timestamp", "User ID", "Triggered Rules", "Action Taken", "Suppressed Actions"];
        const rows = decisions.map(d => [
            d.decision_id,
            d.timestamp,
            d.user_id,
            d.triggered_rules.replace(/\|/g, ', '), // Replace pipe with comma for CSV compatibility
            d.selected_action,
            d.suppressed_actions || 'None'
        ]);

        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.map(cell => `"${cell}"`).join(',')) // Quote all cells
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `decisions_export_${new Date().toISOString()}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };
    return (
        <div className="min-h-screen bg-gray-50 font-sans">
            {/* Branding Header */}
            <header className="bg-[#2855ac] text-white p-6 shadow-md mb-8">
                <div className="container mx-auto flex justify-between items-center">
                    <div className="flex items-center gap-4">
                        {/* Turkcell Logo Placeholder/URL */}
                        <div className="bg-white p-1 rounded">
                            {/* Robust Logo Fix: Use downloaded file or fallback */}
                            <img
                                src="/turkcell_logo.png"
                                onError={(e) => { e.target.src = 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/83/Turkcell_Logo_2000.svg/200px-Turkcell_Logo_2000.svg.png'; }}
                                alt="Turkcell Logo"
                                className="h-8"
                            />
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold flex items-center gap-2">
                                TrustShield <span className="text-[#ffc900]">platformu</span>
                            </h1>
                            <p className="text-xs text-blue-100 opacity-90">Şüpheli İşlem ve Risk Case Yönetimi</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-4">
                        <Link to="/rules" className="bg-white/20 text-white px-4 py-2 rounded font-bold text-sm hover:bg-white/30 transition-colors shadow-sm flex items-center gap-2">
                            <Shield size={16} /> Manage Rules
                        </Link>
                        <Link to="/simulator" target="_blank" rel="noopener noreferrer" className="bg-[#ffc900] text-[#2855ac] px-4 py-2 rounded font-bold text-sm hover:bg-yellow-400 transition-colors shadow-sm">
                            Go to Simulator
                        </Link>
                        <span className="flex items-center gap-2 text-xs font-semibold bg-[#ffc900] text-[#2855ac] px-3 py-1 rounded-full shadow-sm">
                            <Activity size={14} /> System Online
                        </span>
                    </div>
                </div>
            </header>

            <div className="container mx-auto px-6 pb-12 space-y-8">
                {/* Stats Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <StatCard title="Total Users" value={stats.users} icon={Users} color="blue" />
                    <StatCard title="Total Events" value={stats.events} icon={Activity} color="indigo" />
                    <StatCard title="Fraud Cases" value={stats.fraudCases} icon={AlertTriangle} color="red" trend={12} />
                    <StatCard title="Decisions Made" value={stats.decisions} icon={FileText} color="emerald" />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Chart Section */}
                    <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                        <h3 className="text-lg font-semibold text-[#2855ac] mb-6">User Risk Distribution</h3>
                        <div className="h-64">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={chartData} layout="vertical" margin={{ left: 20 }}>
                                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                                    <XAxis type="number" hide />
                                    <YAxis dataKey="name" type="category" width={80} />
                                    <RechartsTooltip cursor={{ fill: 'transparent' }} />
                                    <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={30} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* High Risk Users Small Table */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                        <h3 className="text-lg font-semibold text-[#2855ac] mb-4 flex items-center justify-between">
                            Top Risk Users
                            {/* Critical Badge Removed Here */}
                        </h3>
                        <div className="overflow-y-auto max-h-64">
                            <table className="w-full">
                                <thead className="text-left text-xs text-gray-500 uppercase bg-gray-50 sticky top-0">
                                    <tr>
                                        <th className="p-3">User</th>
                                        <th className="p-3">Score</th>
                                        <th className="p-3">Level</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {users.filter(u => u.risk_score > 0).sort((a, b) => b.risk_score - a.risk_score).slice(0, 5).map(user => (
                                        <tr key={user.user_id} className="hover:bg-gray-50">
                                            <td className="p-3 font-medium text-gray-700">{user.user_id}</td>
                                            <td className="p-3">
                                                <div className="w-full bg-gray-200 rounded-full h-1.5 mt-1">
                                                    <div className="bg-red-500 h-1.5 rounded-full" style={{ width: `${user.risk_score}%` }}></div>
                                                </div>
                                                <span className="text-xs text-gray-500">{user.risk_score}/100</span>
                                            </td>
                                            <td className="p-3">
                                                <span className={`px-2 py-0.5 rounded text-xs font-semibold
                        ${user.risk_level === 'HIGH' ? 'bg-red-100 text-red-600' :
                                                        user.risk_level === 'MEDIUM' ? 'bg-orange-100 text-orange-600' : 'bg-blue-100 text-blue-600'}`}>
                                                    {user.risk_level}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* FRAUD CASE MANAGEMENT TABLE */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden mb-8">
                    <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                        <h3 className="text-lg font-semibold text-[#2855ac] flex items-center gap-2">
                            <AlertTriangle size={18} /> Fraud Case Management
                        </h3>
                    </div>
                    <div className="overflow-x-auto max-h-80">
                        <table className="w-full">
                            <thead className="bg-gray-100 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider sticky top-0">
                                <tr>
                                    <th className="p-4">Case ID</th>
                                    <th className="p-4">User</th>
                                    <th className="p-4">Type</th>
                                    <th className="p-4">Priority</th>
                                    <th className="p-4">Opened At</th>
                                    <th className="p-4">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {fraudCases.map((fc) => (
                                    <tr key={fc.case_id} className="hover:bg-gray-50 transition-colors">
                                        <td className="p-4 text-sm font-medium text-gray-900">{fc.case_id}</td>
                                        <td className="p-4 text-sm text-gray-700">{fc.user_id}</td>
                                        <td className="p-4 text-sm text-gray-700 font-medium">
                                            {fc.case_type.replace(/_/g, ' ')}
                                        </td>
                                        <td className="p-4 text-sm">
                                            <button
                                                className={`px-2 py-1 rounded text-xs font-bold uppercase cursor-pointer hover:opacity-80 transition-opacity
                                                ${fc.priority === 'CRITICAL' ? 'bg-red-200 text-red-900' :
                                                        fc.priority === 'HIGH' ? 'bg-red-100 text-red-700' :
                                                            fc.priority === 'MEDIUM' ? 'bg-orange-100 text-orange-700' :
                                                                'bg-blue-100 text-blue-700'}`}
                                                onClick={async () => {
                                                    const priorities = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
                                                    const currentIndex = priorities.indexOf(fc.priority);
                                                    const nextPriority = priorities[(currentIndex + 1) % priorities.length];

                                                    // Optimistic update
                                                    const updatedCases = fraudCases.map(c =>
                                                        c.case_id === fc.case_id ? { ...c, priority: nextPriority } : c
                                                    );
                                                    setFraudCases(updatedCases);

                                                    try {
                                                        await fetch(`http://localhost:3005/api/fraud-cases/${fc.case_id}`, {
                                                            method: 'PUT',
                                                            headers: { 'Content-Type': 'application/json' },
                                                            body: JSON.stringify({ priority: nextPriority })
                                                        });
                                                    } catch (err) {
                                                        console.error("Failed to update priority", err);
                                                    }
                                                }}
                                                title="Click to cycle priority"
                                            >
                                                {fc.priority}
                                            </button>
                                        </td>
                                        <td className="p-4 text-sm text-gray-500">
                                            {new Date(fc.opened_at).toLocaleString('tr-TR')}
                                        </td>
                                        <td className="p-4 text-sm">
                                            <button
                                                className={`w-28 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-transform active:scale-95 shadow-sm text-center inline-block
                                                    ${fc.status === 'OPEN' ? 'bg-red-100 text-red-600 hover:bg-red-200' :
                                                        fc.status === 'IN-PROGRESS' ? 'bg-orange-100 text-orange-600 hover:bg-orange-200' :
                                                            'bg-green-100 text-green-600 hover:bg-green-200'}`}
                                                onClick={async () => {
                                                    const nextStatus = {
                                                        'OPEN': 'IN-PROGRESS',
                                                        'IN-PROGRESS': 'CLOSED',
                                                        'CLOSED': 'OPEN'
                                                    }[fc.status] || 'OPEN';

                                                    // Optimistic update
                                                    const updatedCases = fraudCases.map(c =>
                                                        c.case_id === fc.case_id ? { ...c, status: nextStatus } : c
                                                    );
                                                    setFraudCases(updatedCases);

                                                    try {
                                                        await fetch(`http://localhost:3005/api/fraud-cases/${fc.case_id}`, {
                                                            method: 'PUT',
                                                            headers: { 'Content-Type': 'application/json' },
                                                            body: JSON.stringify({ status: nextStatus })
                                                        });
                                                    } catch (err) {
                                                        console.error("Failed to update status", err);
                                                        // Revert could be added here
                                                    }
                                                }}
                                                title="Click to advance status"
                                            >
                                                {fc.status}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Recent Decisions Table */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                        <h3 className="text-lg font-semibold text-[#2855ac]">Live Decision Feed</h3>
                        <button onClick={handleExportCSV} className="text-[#2855ac] text-sm hover:underline font-medium">Export CSV</button>
                    </div>
                    <div className="overflow-x-auto max-h-80">
                        <table className="w-full">
                            <thead className="bg-gray-100 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider sticky top-0">
                                <tr>
                                    <th className="p-4">Time</th>
                                    <th className="p-4">User</th>
                                    <th className="p-4">Triggered Rules</th>
                                    <th className="p-4">Action Taken</th>
                                    <th className="p-4">Suppressed Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {decisions.map((decision) => (
                                    <tr key={decision.decision_id} className="hover:bg-gray-50 transition-colors">
                                        <td className="p-4 text-sm text-gray-500">
                                            {new Date(decision.timestamp).toLocaleString('tr-TR')}
                                        </td>
                                        <td className="p-4 text-sm font-medium text-gray-900">{decision.user_id}</td>
                                        <td className="p-4 text-sm text-gray-600">
                                            {decision.triggered_rules.split('|').map(rule => (
                                                <span key={rule} className="inline-block bg-gray-100 text-gray-600 px-2 py-0.5 rounded text-xs mr-2 mb-1 border border-gray-200">
                                                    {rule}
                                                </span>
                                            ))}
                                        </td>
                                        <td className="p-4 text-sm">
                                            <span className="font-medium text-gray-700">{decision.selected_action}</span>
                                        </td>
                                        <td className="p-4 text-sm text-gray-500 italic">
                                            {decision.suppressed_actions || '-'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* NEW: Live Events Stream (Requested Feature) */}
                <div className="bg-white rounded-xl shadow-lg border-t-4 border-[#ffc900] overflow-hidden mt-8">
                    <div className="p-6 bg-[#2855ac] text-white flex justify-between items-center">
                        <div className="flex items-center gap-3">
                            <Activity size={24} className="text-[#ffc900]" />
                            <h1 className="text-xl font-bold">Risk <span className="text-[#ffc900]">Dashboard</span></h1>
                        </div>
                        <div>
                            <span className="text-xs bg-white/10 px-3 py-1 rounded-full text-white/80 ml-4">
                                Real-time Ingestion
                            </span>
                        </div>
                    </div>
                    {/* Scrollable Container */}
                    <div className="overflow-y-auto max-h-[500px]">
                        <table className="w-full">
                            <thead className="bg-gray-100 text-left text-xs font-bold text-gray-600 uppercase tracking-wider sticky top-0 z-10 shadow-sm">
                                <tr>
                                    <th className="p-4">Event ID</th>
                                    <th className="p-4">Timestamp</th>
                                    <th className="p-4">Type</th>
                                    <th className="p-4">Service</th>
                                    <th className="p-4">Value</th>
                                    <th className="p-4">User</th>
                                    <th className="p-4">Metadata</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {events.map((event) => (
                                    <tr key={event.event_id} className="hover:bg-blue-50 transition-colors group">
                                        <td className="p-4 text-xs font-mono text-gray-500 group-hover:text-[#2855ac]">{event.event_id}</td>
                                        <td className="p-4 text-sm text-gray-700">{new Date(event.timestamp).toLocaleString('tr-TR')}</td>
                                        <td className="p-4">
                                            <span className="px-2 py-1 bg-gray-100 rounded text-xs font-semibold text-gray-700 border border-gray-200">
                                                {event.event_type}
                                            </span>
                                        </td>
                                        <td className="p-4 text-sm font-medium text-gray-800">{event.service}</td>
                                        <td className="p-4 text-sm text-gray-600">
                                            {event.value} <span className="text-xs text-gray-400">{event.unit}</span>
                                        </td>
                                        <td className="p-4 text-sm font-bold text-[#2855ac]">{event.user_id}</td>
                                        <td className="p-4 text-xs font-mono text-gray-500 max-w-xs truncate" title={event.meta}>
                                            {event.meta}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default AdminDashboard;
