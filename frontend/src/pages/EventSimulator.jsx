import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
    Smartphone, Send, Lock, Wifi, Battery, Signal, User, CreditCard,
    ShoppingCart, Globe, AlertTriangle, ShieldCheck, Activity, Tv
} from 'lucide-react';

const EventSimulator = () => {
    const [activeUser, setActiveUser] = useState('U1');
    const [loading, setLoading] = useState(false);
    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error' | 'danger', message: '' }
    const [lastDecision, setLastDecision] = useState(null);

    const simulateEvent = async (service, eventType, value, meta) => {
        setLoading(true);
        setFeedback(null);
        setLastDecision(null);

        const payload = {
            user_id: activeUser,
            service,
            event_type: eventType,
            value: value || 1,
            unit: 'COUNT',
            meta: meta || ''
        };

        try {
            const res = await fetch('http://localhost:3005/api/events', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            setLoading(false);

            if (data.success) {
                setLastDecision(data.decision);
                const action = data.decision?.selected_action;

                if (action === 'FORCE_2FA' || action === 'TEMPORARY_BLOCK' || action === 'OPEN_FRAUD_CASE') {
                    setFeedback({ type: 'danger', message: `Risk Detected! System Triggered: ${action}` });
                } else {
                    setFeedback({ type: 'success', message: 'Transaction Approved Successfully' });
                }
            } else {
                setFeedback({ type: 'error', message: 'System Error during simulation' });
            }
        } catch (err) {
            setLoading(false);
            setFeedback({ type: 'error', message: 'Connection Error with Backend' });
        }
    };

    // Action Card Component
    const ActionCard = ({ title, desc, risk, icon: Icon, color, onClick }) => (
        <button
            onClick={onClick}
            disabled={loading}
            className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 hover:shadow-md hover:border-blue-200 transition-all text-left flex items-start gap-4 group disabled:opacity-50"
        >
            <div className={`p-3 rounded-lg ${color} text-white shadow-sm group-hover:scale-110 transition-transform`}>
                <Icon size={24} />
            </div>
            <div>
                <h4 className="font-bold text-gray-800 text-sm mb-1">{title}</h4>
                <p className="text-xs text-gray-500 mb-2">{desc}</p>
                <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded
                    ${risk === 'HIGH' ? 'bg-red-100 text-red-600' :
                        risk === 'MEDIUM' ? 'bg-orange-100 text-orange-600' : 'bg-green-100 text-green-600'}`}>
                    {risk} Risk
                </span>
            </div>
        </button>
    );

    return (
        <div className="min-h-screen bg-gray-50 font-sans">
            {/* Header */}
            <header className="bg-[#2855ac] text-white p-4 shadow-md sticky top-0 z-50">
                <div className="container mx-auto flex justify-between items-center">
                    <div className="flex items-center gap-4">
                        <div className="bg-white p-1 rounded">
                            <img
                                src="/turkcell_logo.png"
                                onError={(e) => { e.target.src = 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/83/Turkcell_Logo_2000.svg/200px-Turkcell_Logo_2000.svg.png'; }}
                                alt="Turkcell Logo"
                                className="h-6"
                            />
                        </div>
                        <h1 className="text-xl font-bold">TrustShield <span className="text-[#ffc900]">Simulator</span></h1>
                    </div>
                    <div>
                        <Link to="/" className="bg-white text-[#2855ac] px-4 py-2 rounded font-bold text-sm hover:bg-gray-100 transition-colors">
                            Back to Dashboard
                        </Link>
                    </div>
                </div>
            </header>

            <main className="container mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">

                {/* Left Panel: User Context */}
                <div className="lg:col-span-3 space-y-6">
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                        <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">Select Persona</h3>
                        <div className="space-y-3">
                            {['U1', 'U2', 'U3', 'U4', 'U5'].map(u => (
                                <button
                                    key={u}
                                    onClick={() => setActiveUser(u)}
                                    className={`w-full flex items-center justify-between p-3 rounded-lg border transition-colors
                                        ${activeUser === u
                                            ? 'bg-blue-50 border-blue-500 text-blue-700'
                                            : 'border-gray-200 hover:bg-gray-50'}`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold
                                            ${activeUser === u ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-600'}`}>
                                            {u}
                                        </div>
                                        <div className="text-left">
                                            <div className="font-bold text-sm">User {u}</div>
                                            <div className="text-xs opacity-70">Simulation Profile</div>
                                        </div>
                                    </div>
                                    {activeUser === u && <div className="w-2 h-2 rounded-full bg-blue-500"></div>}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="bg-gradient-to-br from-[#2855ac] to-[#1e408a] p-6 rounded-xl shadow-lg text-white">
                        <div className="flex items-center gap-3 mb-4">
                            <Activity size={20} className="text-[#ffc900]" />
                            <h3 className="font-bold">Live Status</h3>
                        </div>
                        <div className="bg-white/10 rounded-lg p-4 backdrop-blur-sm">
                            <span className="text-xs text-blue-100 block mb-1">Active User ID</span>
                            <span className="text-2xl font-mono font-bold tracking-wider">{activeUser}</span>
                        </div>
                        <p className="text-xs text-blue-200 mt-4 leading-relaxed">
                            Simulate real-world events to test the rule engine's response correctly.
                        </p>
                    </div>
                </div>

                {/* Right Panel: Actions & Feedback */}
                <div className="lg:col-span-9 space-y-8">

                    {/* Feedback Section */}
                    <AnimatePresence>
                        {feedback && (
                            <motion.div
                                initial={{ opacity: 0, y: -20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, height: 0 }}
                                className={`p-4 rounded-lg shadow-sm border-l-4 flex items-center justify-between
                                    ${feedback.type === 'danger' ? 'bg-red-50 border-red-500 text-red-700' :
                                        feedback.type === 'success' ? 'bg-green-50 border-green-500 text-green-700' : 'bg-gray-100 border-gray-500 text-gray-700'}`}
                            >
                                <div className="flex items-center gap-3">
                                    {feedback.type === 'danger' ? <AlertTriangle /> : <ShieldCheck />}
                                    <div>
                                        <h4 className="font-bold text-sm">{feedback.message}</h4>
                                        {lastDecision && (
                                            <div className="text-xs mt-1 font-mono opacity-80">
                                                ID: {lastDecision.decision_id} | Rules: {lastDecision.triggered_rules || 'None'}
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <button onClick={() => setFeedback(null)} className="text-sm font-bold opacity-60 hover:opacity-100">DISMISS</button>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Action Grids */}

                    {/* Financial */}
                    <section>
                        <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                            <CreditCard className="text-[#2855ac]" size={20} /> Financial Transactions
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <ActionCard
                                title="Coffee Shop"
                                desc="50 TRY - Paycell"
                                risk="LOW"
                                icon={ShoppingCart}
                                color="bg-blue-500"
                                onClick={() => simulateEvent('Paycell', 'PAYMENT', 50, 'merchant=Starbucks;sim_risk=LOW')}
                            />
                            <ActionCard
                                title="Grocery Shopping"
                                desc="65 TRY - Paycell"
                                risk="LOW"
                                icon={ShoppingCart}
                                color="bg-blue-500"
                                onClick={() => simulateEvent('Paycell', 'PAYMENT', 65, 'merchant=Migros;sim_risk=LOW')}
                            />
                            <ActionCard
                                title="Jewelry Store"
                                desc="15,000 TRY - Paycell"
                                risk="MEDIUM"
                                icon={AlertTriangle}
                                color="bg-orange-500"
                                onClick={() => simulateEvent('Paycell', 'PAYMENT', 15000, 'merchant=GiftCards;sim_risk=MEDIUM')}
                            />
                            <ActionCard
                                title="Crypto Exchange"
                                desc="50,000 TRY - Paycell"
                                risk="HIGH"
                                icon={AlertTriangle}
                                color="bg-red-500"
                                onClick={() => simulateEvent('Paycell', 'PAYMENT', 50000, 'merchant=BinanceTR;sim_risk=HIGH')}
                            />
                            <ActionCard
                                title="Gaming Credits"
                                desc="250 TRY - Paycell"
                                risk="LOW"
                                icon={CreditCard}
                                color="bg-indigo-500"
                                onClick={() => simulateEvent('Paycell', 'PAYMENT', 250, 'merchant=Steam;sim_risk=LOW')}
                            />
                        </div>
                    </section>

                    {/* Account & Security */}
                    <section>
                        <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                            <Lock className="text-[#2855ac]" size={20} /> Security & Account
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <ActionCard
                                title="Normal Login"
                                desc="BiP - Known Device"
                                risk="LOW"
                                icon={ShieldCheck}
                                color="bg-green-600"
                                onClick={() => simulateEvent('BiP', 'LOGIN', 1, 'device=Known;ip=Turkey;sim_risk=LOW')}
                            />
                            <ActionCard
                                title="New Device Login"
                                desc="BiP - Unknown IP"
                                risk="MEDIUM"
                                icon={Smartphone}
                                color="bg-orange-500"
                                onClick={() => simulateEvent('BiP', 'LOGIN', 1, 'device=NewiPhone;ip_risk=Medium;sim_risk=MEDIUM')}
                            />
                            <ActionCard
                                title="Suspicious Login"
                                desc="BiP - Nigerian IP"
                                risk="HIGH"
                                icon={Globe}
                                color="bg-red-600"
                                onClick={() => simulateEvent('BiP', 'LOGIN', 1, 'device=new;ip_risk=high;country=NG;sim_risk=HIGH')}
                            />
                            <ActionCard
                                title="Change Password"
                                desc="Account Settings"
                                risk="LOW"
                                icon={Lock}
                                color="bg-gray-600"
                                onClick={() => simulateEvent('Account', 'HESABIM', 1, 'action=password_change;sim_risk=LOW')}
                            />
                        </div>
                    </section>

                    {/* Services */}
                    <section>
                        <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                            <Tv className="text-[#2855ac]" size={20} /> Digital Services
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <ActionCard
                                title="TV+ Subscription"
                                desc="Premium Plan"
                                risk="LOW"
                                icon={Tv}
                                color="bg-purple-500"
                                onClick={() => simulateEvent('TV+', 'SUBSCRIPTION', 1, 'plan=Premium;sim_risk=LOW')}
                            />
                            <ActionCard
                                title="Night Data Usage"
                                desc="Superonline - 50GB"
                                risk="MEDIUM"
                                icon={Wifi}
                                color="bg-teal-500"
                                onClick={() => simulateEvent('Superonline', 'USAGE', 50, 'time=03:00;unit=GB;night_usage=true;sim_risk=MEDIUM')}
                            />
                        </div>
                    </section>

                </div>
            </main>
        </div>
    );
};

export default EventSimulator;
