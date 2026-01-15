import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Shield, ArrowLeft, Plus, Save, Trash2, Edit2, X } from 'lucide-react';

const RuleManagement = () => {
    const [rules, setRules] = useState([]);
    const [loading, setLoading] = useState(true);
    const [editingRule, setEditingRule] = useState(null); // null = list mode, object = edit/create mode
    const [formData, setFormData] = useState({
        rule_id: '',
        condition: '',
        action: 'ANOMALY_ALERT',
        priority: 0,
        is_active: true
    });

    const fetchRules = async () => {
        try {
            const res = await fetch('http://localhost:3005/api/risk-rules');
            const data = await res.json();
            setRules(data);
            setLoading(false);
        } catch (err) {
            console.error(err);
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchRules();
    }, []);

    const handleEdit = (rule) => {
        setEditingRule(rule);
        setFormData({
            rule_id: rule.rule_id,
            condition: rule.condition,
            action: rule.action,
            priority: rule.priority,
            is_active: rule.is_active
        });
    };

    const handleCreate = () => {
        setEditingRule({ isNew: true });
        setFormData({
            rule_id: '',
            condition: '',
            action: 'ANOMALY_ALERT',
            priority: 0,
            is_active: true
        });
    };

    const handleSave = async () => {
        try {
            const isNew = editingRule.isNew;
            const url = isNew
                ? 'http://localhost:3005/api/risk-rules'
                : `http://localhost:3005/api/risk-rules/${formData.rule_id}`;
            const method = isNew ? 'POST' : 'PUT';

            await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });

            setEditingRule(null);
            fetchRules(); // Refresh list
        } catch (err) {
            console.error("Save failed", err);
        }
    };

    const handleDelete = async (id) => {
        if (!confirm('Are you sure you want to delete this rule?')) return;
        try {
            await fetch(`http://localhost:3005/api/risk-rules/${id}`, { method: 'DELETE' });
            fetchRules();
        } catch (err) {
            console.error("Delete failed", err);
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 font-sans">
            <header className="bg-[#2855ac] text-white p-6 shadow-md mb-8">
                <div className="container mx-auto flex justify-between items-center">
                    <div className="flex items-center gap-4">
                        <h1 className="text-2xl font-bold flex items-center gap-2">
                            Rule <span className="text-[#ffc900]">Management</span>
                        </h1>
                    </div>
                    <div>
                        <Link to="/" className="bg-white text-[#2855ac] px-4 py-2 rounded font-bold text-sm hover:bg-gray-100 transition-colors flex items-center gap-2">
                            <ArrowLeft size={16} /> Back to Dashboard
                        </Link>
                    </div>
                </div>
            </header>

            <div className="container mx-auto px-6 pb-12">
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                        <h3 className="text-lg font-semibold text-[#2855ac] flex items-center gap-2">
                            <Shield size={18} /> Risk Rules Configuration
                        </h3>
                        {!editingRule && (
                            <button onClick={handleCreate} className="bg-[#2855ac] text-white px-4 py-2 rounded font-bold text-sm hover:bg-blue-700 transition-colors flex items-center gap-2">
                                <Plus size={16} /> Add New Rule
                            </button>
                        )}
                    </div>

                    {/* EDIT FORM */}
                    {editingRule ? (
                        <div className="p-6 bg-gray-50">
                            <div className="bg-white p-6 rounded shadow-sm border border-gray-200 max-w-2xl mx-auto">
                                <h4 className="text-md font-bold text-gray-700 mb-4">{editingRule.isNew ? 'Create New Rule' : 'Edit Rule'}</h4>
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Rule ID</label>
                                        <input
                                            type="text"
                                            className="w-full border border-gray-300 rounded p-2 text-sm"
                                            value={formData.rule_id}
                                            onChange={e => setFormData({ ...formData, rule_id: e.target.value })}
                                            disabled={!editingRule.isNew} // ID cannot change after creation
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Condition (JS Expression)</label>
                                        <textarea
                                            className="w-full border border-gray-300 rounded p-2 text-sm font-mono"
                                            rows="3"
                                            value={formData.condition}
                                            onChange={e => setFormData({ ...formData, condition: e.target.value })}
                                            placeholder="e.g. service == 'BiP' && value > 1000"
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Action</label>
                                            <select
                                                className="w-full border border-gray-300 rounded p-2 text-sm"
                                                value={formData.action}
                                                onChange={e => setFormData({ ...formData, action: e.target.value })}
                                            >
                                                <option value="ANOMALY_ALERT">ANOMALY_ALERT</option>
                                                <option value="PAYMENT_REVIEW">PAYMENT_REVIEW</option>
                                                <option value="TEMPORARY_BLOCK">TEMPORARY_BLOCK</option>
                                                <option value="FORCE_2FA">FORCE_2FA</option>
                                                <option value="OPEN_FRAUD_CASE">OPEN_FRAUD_CASE</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Priority (Higher wins)</label>
                                            <input
                                                type="number"
                                                className="w-full border border-gray-300 rounded p-2 text-sm"
                                                value={formData.priority}
                                                onChange={e => setFormData({ ...formData, priority: parseInt(e.target.value) })}
                                            />
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            id="isActive"
                                            checked={formData.is_active}
                                            onChange={e => setFormData({ ...formData, is_active: e.target.checked })}
                                        />
                                        <label htmlFor="isActive" className="text-sm font-medium text-gray-700">Rule Active</label>
                                    </div>
                                    <div className="flex justify-end gap-3 mt-4">
                                        <button onClick={() => setEditingRule(null)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded text-sm font-medium">Cancel</button>
                                        <button onClick={handleSave} className="px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded text-sm font-bold flex items-center gap-2">
                                            <Save size={16} /> Save Rule
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        /* LIST TABLE */
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead className="bg-gray-100 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">
                                    <tr>
                                        <th className="p-4">ID</th>
                                        <th className="p-4">Condition</th>
                                        <th className="p-4">Action</th>
                                        <th className="p-4">Priority</th>
                                        <th className="p-4">Status</th>
                                        <th className="p-4 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {rules.map((rule) => (
                                        <tr key={rule.rule_id} className="hover:bg-gray-50">
                                            <td className="p-4 text-sm font-bold text-[#2855ac]">{rule.rule_id}</td>
                                            <td className="p-4 text-xs font-mono text-gray-600 max-w-md truncate" title={rule.condition}>
                                                {rule.condition}
                                            </td>
                                            <td className="p-4">
                                                <span className="px-2 py-1 bg-gray-100 rounded text-xs font-semibold text-gray-700 border border-gray-200">
                                                    {rule.action}
                                                </span>
                                            </td>
                                            <td className="p-4 text-sm text-gray-700">{rule.priority}</td>
                                            <td className="p-4">
                                                <span className={`px-2 py-0.5 rounded text-xs font-bold ${rule.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                                                    {rule.is_active ? 'ACTIVE' : 'INACTIVE'}
                                                </span>
                                            </td>
                                            <td className="p-4 text-right flex justify-end gap-2">
                                                <button onClick={() => handleEdit(rule)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded">
                                                    <Edit2 size={16} />
                                                </button>
                                                <button onClick={() => handleDelete(rule.rule_id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded">
                                                    <Trash2 size={16} />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default RuleManagement;
