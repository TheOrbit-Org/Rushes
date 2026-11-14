import { useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { useSelector } from 'react-redux';
import { selectUser } from '../../store/slices/authSlice';

export default function OnlinePresence() {
    const user = useSelector(selectUser);

    useEffect(() => {
        const userId = user?.id || user?._id;
        if (!userId) return;

        const updatePresence = async (isOnline) => {
            try {
                if (isOnline) {
                    await fetch('/api/presence/heartbeat', { method: 'POST' });
                }
            } catch (error) {
                console.error('Presence error:', error);
            }
        };

        // Set online on load
        if (document.visibilityState === 'visible') {
            updatePresence(true);
        }

        // Heartbeat only when tab is visible (prevents background tab DB write storms)
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                updatePresence(true);
            }
        }, 45000);

        // Set offline on unload
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                updatePresence(false);
            }
        };

        const handleBeforeUnload = () => {
            updatePresence(false);
        };

        window.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('beforeunload', handleBeforeUnload);
        window.addEventListener('pagehide', handleBeforeUnload);

        return () => {
            clearInterval(interval);
            updatePresence(false);
            window.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('beforeunload', handleBeforeUnload);
            window.removeEventListener('pagehide', handleBeforeUnload);
        };
    }, [user?.id, user?._id]);

    return null; // Invisible component
}
