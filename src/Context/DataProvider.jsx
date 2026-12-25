"use client";
import React, { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import DataContext from './DataContext';
import { useSession } from '@/app/lib/auth-client';

const THEME_STORAGE_KEY = 'theme';
const themeListeners = new Set();

const getStoredTheme = () => {
    if (typeof window === 'undefined') return 'light';
    try {
        return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
        return 'light';
    }
};

const getServerTheme = () => 'light';

const subscribeTheme = (callback) => {
    themeListeners.add(callback);
    const handleStorage = (e) => {
        if (!e.key || e.key === THEME_STORAGE_KEY) {
            callback();
        }
    };
    if (typeof window !== 'undefined') {
        window.addEventListener('storage', handleStorage);
    }
    return () => {
        themeListeners.delete(callback);
        if (typeof window !== 'undefined') {
            window.removeEventListener('storage', handleStorage);
        }
    };
};

const applyThemeToDom = (nextTheme) => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const resolved = nextTheme === 'dark' ? 'dark' : 'light';
    const current = root.getAttribute('data-theme');
    const isChanging = current !== resolved || root.classList.contains('dark') !== (resolved === 'dark');

    let styleEl = null;
    if (isChanging && document.head) {
        styleEl = document.createElement('style');
        styleEl.textContent =
            '*:not(.toggle), *:not(.toggle)::before, *:not(.toggle)::after { transition: none !important; }';
        document.head.appendChild(styleEl);
    }

    root.setAttribute('data-theme', resolved);
    root.classList.toggle('dark', resolved === 'dark');

    if (styleEl) {
        void window.getComputedStyle(root).opacity;
        window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
                styleEl.remove();
            });
        });
    }
};

const DataProvider = ({ children }) => {


    const selectRef = useRef(null);
    const theme = useSyncExternalStore(subscribeTheme, getStoredTheme, getServerTheme);

    useEffect(() => {
        applyThemeToDom(theme);
    }, [theme]);

    const setTheme = useCallback((next) => {
        const current = getStoredTheme();
        const resolved = (typeof next === 'function' ? next(current) : next) === 'dark' ? 'dark' : 'light';
        try {
            window.localStorage.setItem(THEME_STORAGE_KEY, resolved);
        } catch {}
        applyThemeToDom(resolved);
        themeListeners.forEach((fn) => fn());
    }, []);

    const toggleTheme = useCallback(() => {
        setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
    }, [setTheme]);

    const value = {
        selectRef,
        theme,
        setTheme,
        toggleTheme
    }
    return (
        <DataContext value={value}>
            {children}
        </DataContext>
    );
};

export default DataProvider;