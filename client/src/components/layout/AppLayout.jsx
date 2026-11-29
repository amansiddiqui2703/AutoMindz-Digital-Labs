import { useState, useEffect } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import Sidebar from './Sidebar';
import ChatBot from '../ChatBot';
import ProfileDropdown from './ProfileDropdown';
import NotificationCenter from '../NotificationCenter';
import { Bell, MailOpen, MousePointerClick, MessageSquare, Menu, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import SEO from '../SEO.jsx';

export default function AppLayout() {
    const { isAuthenticated, loading } = useAuth();
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    useEffect(() => {
        if (!isAuthenticated) return;
        const token = localStorage.getItem('automindz_token');
        if (!token) return;

        let source;
        const connectSSE = async () => {
            try {
                const { data } = await api.post('/events/ticket');
                const baseUrl = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000/api/v1' : '/api/v1');
                const url = `${baseUrl}/events?ticket=${data.ticket}`;
                source = new EventSource(url);

                source.addEventListener('notification', (e) => {
                    try {
                        const data = JSON.parse(e.data);
                        
                        // Dispatch custom event for NotificationCenter
                        const customEvent = new CustomEvent('analytics_update_notif', { detail: data });
                        window.dispatchEvent(customEvent);

                        toast((t) => (
                            <div className="flex items-start gap-3">
                                <div className="w-8 h-8 rounded-full bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                                    {data.icon === 'MailOpen' && <MailOpen className="w-4 h-4 text-primary-500" />}
                                    {data.icon === 'MousePointerClick' && <MousePointerClick className="w-4 h-4 text-primary-500" />}
                                    {data.icon === 'MessageSquare' && <MessageSquare className="w-4 h-4 text-primary-500" />}
                                    {!data.icon && <Bell className="w-4 h-4 text-primary-500" />}
                                </div>
                                <div>
                                    <p className="font-semibold text-sm">{data.title}</p>
                                    <p className="text-xs text-surface-500 mt-0.5">{data.message}</p>
                                </div>
                            </div>
                        ));
                    } catch (err) {
                        console.error('SSE Error:', err);
                    }
                });
            } catch (err) {
                console.error("SSE connection failed:", err);
            }
        };

        connectSSE();

        return () => {
            if (source) source.close();
        };
    }, [isAuthenticated]);

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-surface-50 dark:bg-surface-950">
                <div className="w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (!isAuthenticated) return <Navigate to="/login" replace />;

    return (
        <div className="min-h-screen bg-surface-50 dark:bg-surface-950 transition-colors duration-300">
            <SEO title="Workspace | AutoMindz" description="AutoMindz authenticated workspace" noIndex={true} />
            <Sidebar isOpen={isMobileMenuOpen} onClose={() => setIsMobileMenuOpen(false)} />
            <main className="md:ml-64 relative flex flex-col min-h-screen transition-all duration-300">
                {/* Mobile Top Bar */}
                <div className="md:hidden sticky top-0 z-20 w-full bg-white dark:bg-surface-900 border-b border-surface-200 dark:border-surface-800 px-4 py-3 flex justify-between items-center">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center">
                            <Zap className="w-4 h-4 text-white" />
                        </div>
                        <h1 className="text-base font-bold bg-gradient-to-r from-primary-500 to-accent-500 bg-clip-text text-transparent">AutoMindz</h1>
                    </div>
                    <button 
                        onClick={() => setIsMobileMenuOpen(true)}
                        className="p-2 -mr-2 rounded-lg text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800"
                    >
                        <Menu className="w-6 h-6" />
                    </button>
                </div>

                {/* Header for Profile Dropdown and Notifications */}
                <header className="hidden md:flex sticky top-0 z-20 w-full bg-surface-50/80 dark:bg-surface-950/80 backdrop-blur-md border-b border-surface-200 dark:border-surface-800 px-8 py-3 justify-end items-center gap-4 transition-colors duration-300">
                    <NotificationCenter />
                    <ProfileDropdown />
                </header>
                
                <div className="flex-1 p-4 md:p-8 animate-in w-full max-w-full overflow-x-hidden">
                    <Outlet />
                </div>
            </main>
            <ChatBot />
        </div>
    );
}
