import React from 'react';
import { motion } from 'framer-motion';

const StatCard = ({ title, value, icon: Icon, trend, color = "blue" }) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`bg-white p-6 rounded-xl shadow-sm border border-${color}-100 relative overflow-hidden`}
        >
            <div className={`absolute top-0 right-0 p-4 opacity-10 text-${color}-500`}>
                <Icon size={48} />
            </div>
            <div>
                <p className="text-gray-500 text-sm font-medium uppercase tracking-wider">{title}</p>
                <h3 className="text-3xl font-bold text-gray-800 mt-2">{value}</h3>
                {trend && (
                    <div className="flex items-center mt-2">
                        <span className={`text-sm font-medium ${trend >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                            {trend > 0 ? '+' : ''}{trend}%
                        </span>
                        <span className="text-xs text-gray-400 ml-2">vs last hour</span>
                    </div>
                )}
            </div>
        </motion.div>
    );
};

export default StatCard;
