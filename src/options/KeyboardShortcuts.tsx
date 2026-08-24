import React, { useEffect, useState } from 'react';

/**
 * Reports the extension's keyboard shortcuts.
 *
 * This panel deliberately cannot change them. The manifest only *suggests*
 * keys -- Chrome owns the actual bindings and exposes them at
 * chrome://extensions/shortcuts, which is also the only place a conflict with
 * another extension can be resolved. Rendering an editor here would be
 * pretending to a control this page does not have.
 *
 * Two commands ship without a suggested key on purpose: Chrome honours at most
 * four suggestions, and silently drops any that collide with an existing
 * binding. Leaving the less-used pair unbound means the two that matter get the
 * keys, and the rest are one click away rather than invisible.
 */
const SHORTCUTS_URL = 'chrome://extensions/shortcuts';

/** Chrome returns commands unordered; show them in the order they matter. */
const COMMAND_ORDER = ['toggle-timer', 'start-focus', 'stop-timer', 'open-history'];

function orderOf(name: string | undefined): number {
  const index = COMMAND_ORDER.indexOf(name ?? '');
  return index === -1 ? COMMAND_ORDER.length : index;
}

const KeyCombo: React.FC<{ shortcut: string }> = ({ shortcut }) => (
  <span className="flex items-center gap-1">
    {shortcut.split('+').map((key, i) => (
      <React.Fragment key={i}>
        {i > 0 && <span className="text-xs text-gray-400 dark:text-gray-600">+</span>}
        <kbd className="mk-kbd">{key}</kbd>
      </React.Fragment>
    ))}
  </span>
);

const KeyboardShortcuts: React.FC = () => {
  const [commands, setCommands] = useState<chrome.commands.Command[] | null>(null);

  useEffect(() => {
    if (!chrome.commands?.getAll) {
      setCommands([]);
      return;
    }
    chrome.commands
      .getAll()
      .then(setCommands)
      .catch(error => {
        console.error('[KeyboardShortcuts] Could not read commands:', error);
        setCommands([]);
      });
  }, []);

  const openShortcutsPage = () => {
    // A plain <a href="chrome://..."> is blocked from extension pages;
    // tabs.create is the sanctioned route and needs no "tabs" permission.
    chrome.tabs.create({ url: SHORTCUTS_URL }).catch(error =>
      console.error('[KeyboardShortcuts] Could not open shortcuts page:', error)
    );
  };

  if (commands === null) {
    return <div className="text-sm text-gray-500 dark:text-gray-400">Loading shortcuts…</div>;
  }

  // `_execute_action` and friends carry no description; they are Chrome's, not ours.
  const items = commands
    .filter(command => command.description)
    .sort((a, b) => orderOf(a.name) - orderOf(b.name));

  return (
    <div className="space-y-4">
      {items.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Shortcuts are unavailable in this context.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map(command => (
            <li key={command.name} className="flex items-center gap-3">
              <span className="text-base text-gray-700 dark:text-gray-300 flex-1">
                {command.description}
              </span>
              {command.shortcut ? (
                <KeyCombo shortcut={command.shortcut} />
              ) : (
                <span className="text-sm text-gray-400 dark:text-gray-500 italic">Not set</span>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-4">
        <button type="button" className="mk-button" onClick={openShortcutsPage}>
          Change shortcuts
        </button>
        <span className="text-sm text-gray-600 dark:text-gray-400">
          Opens browser's shortcut settings, where every key can be reassigned.
        </span>
      </div>
    </div>
  );
};

export default KeyboardShortcuts;
