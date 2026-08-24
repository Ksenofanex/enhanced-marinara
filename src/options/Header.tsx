import React from 'react';
import { Link, useLocation } from 'react-router';

const NAV_ITEMS = [
  { to: 'settings', path: '/settings', label: 'Settings' },
  { to: 'history', path: '/history', label: 'History' }
] as const;

const Header: React.FC = () => {
  const location = useLocation();

  /**
   * The selected tab was `bg-red-900` in both themes while the header itself is
   * `bg-red-700 dark:bg-red-900` -- so in dark mode the pill was exactly the
   * colour behind it and there was no way to tell which page you were on.
   * Each theme now steps one shade past its own header.
   */
  const linkClasses = (path: string) => {
    const isActive = location.pathname === path;
    return [
      'px-6 py-1 rounded-full text-base tracking-wide transition-colors',
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70',
      isActive
        ? 'bg-red-900 dark:bg-red-950 shadow-md text-white'
        : 'text-white/80 hover:bg-red-800 dark:hover:bg-red-800 hover:text-white'
    ].join(' ');
  };

  return (
    <header className="bg-red-700 dark:bg-red-900 text-white">
      {/* Title and Icon Row */}
      <div className="flex items-center justify-center py-4">
        <img
          src="/images/48.png"
          alt=""
          className="w-8 h-8 mr-2"
        />
        <h1 className="text-3xl">
          Enhanced Marinara&#8482;: Pomodoro&#174; Assistant
        </h1>
      </div>

      {/* Navigation Links Row */}
      <nav className="flex justify-center pb-2">
        <div className="flex space-x-4">
          {NAV_ITEMS.map(item => (
            <Link
              key={item.to}
              to={item.to}
              aria-current={location.pathname === item.path ? 'page' : undefined}
              className={linkClasses(item.path)}
            >
              {item.label.toUpperCase()}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
};

export default Header;
