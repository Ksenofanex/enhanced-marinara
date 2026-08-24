import React from 'react';
import { 
  PomodoroHistory, 
  clearSessionHistory, 
  ImportData, 
  mergeHistory, 
  createExportData,
  createCsvData,
  CsvRow
} from "../background/core/pomodoro-history";
import { downloadFile, readTextFile } from './file-transfer';

interface HistoryExportImportProps {
  pomodoroHistory: PomodoroHistory | null;
}

interface HistoryButton {
  label: string;
  description: string;
  onClick?: () => void;
  /** Actions that operate on existing history are dead without any. */
  needsHistory?: boolean;
}

// Constants
const BUTTON_STYLE =
  "flex-none w-[185px] text-[15px] cursor-pointer bg-transparent px-[10px] py-[10px] rounded-[40px] border transition-colors " +
  "text-gray-600 border-gray-500 hover:text-red-700 hover:border-red-700 " +
  "dark:text-gray-200 dark:border-gray-500 dark:hover:text-red-400 dark:hover:border-red-400 " +
  "focus:outline-none focus-visible:ring-[3px] focus-visible:ring-red-700/25 " +
  "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-gray-600 disabled:hover:border-gray-500 " +
  "dark:disabled:hover:text-gray-200 dark:disabled:hover:border-gray-500";
const CSV_HEADER = 'End (ISO 8601),End Date,End Time (24 Hour),End Timestamp (Unix),End Timezone (UTC Offset Minutes),Duration (Seconds)';
const CLEAR_HISTORY_CONFIRMATION = 'Permanently delete all Pomodoro history?';
const MERGE_CONFIRMATION = 'Merge the imported history with your existing history?';

const HistoryButton: React.FC<HistoryButton & { disabled?: boolean }> = ({
  label,
  description,
  onClick,
  disabled
}) => (
  <div className="flex items-center gap-4">
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={BUTTON_STYLE}
    >
      {label}
    </button>
    <span className={`text-sm ${disabled ? 'text-gray-400 dark:text-gray-600' : 'text-gray-600 dark:text-gray-400'}`}>
      {description}
    </span>
  </div>
);

const HistoryExportImport: React.FC<HistoryExportImportProps> = ({ pomodoroHistory }) => {
  const handleExport = () => {
    // Defensive only -- the button is disabled without history.
    if (!pomodoroHistory) return;

    const exportData = createExportData(pomodoroHistory);
    const jsonString = JSON.stringify(exportData);
    downloadFile(jsonString, 'pomodoro_history.json', 'application/json');
  };

  const handleCsvExport = () => {
    // Defensive only -- the button is disabled without history.
    if (!pomodoroHistory) return;

    const rows = createCsvData(pomodoroHistory);
    const csvRows = [
      CSV_HEADER,
      ...rows.map(row => [
        row.isoDate,
        row.dateStr,
        row.timeStr,
        row.timestamp,
        row.timezoneOffset,
        row.duration
      ].join(','))
    ];

    downloadFile(csvRows.join('\n'), 'pomodoro_history.csv', 'text/csv;charset=utf-8;');
  };

  const handleImport = async () => {
    try {
      const content = await readTextFile('.json');
      if (!content) return;

      let importedData: ImportData;
      try {
        importedData = JSON.parse(content);
      } catch (e) {
        alert('Invalid JSON file format');
        return;
      }

      // Validate imported data structure
      if (!importedData.durations || !importedData.pomodoros || !importedData.timezones || !importedData.version) {
        alert('Invalid history file format');
        return;
      }

      if (!confirm(MERGE_CONFIRMATION)) return;

      // Merge the imported history with existing history
      await mergeHistory(importedData);

      // Refresh the page to show updated history
      window.location.reload();
    } catch (error) {
      console.error('Error importing history:', error);
      alert('Error importing history file');
    }
  };

  const handleClearHistory = async () => {
    if (confirm(CLEAR_HISTORY_CONFIRMATION)) {
      await clearSessionHistory();
      window.location.reload();
    }
  };

  const hasHistory = (pomodoroHistory?.completion_timestamps?.length ?? 0) > 0;

  const buttons: HistoryButton[] = [
    {
      label: 'Save as CSV',
      description: 'Use with Excel, Google Sheets, or other spreadsheet software.',
      onClick: handleCsvExport,
      needsHistory: true
    },
    {
      label: 'Export',
      description: 'For backup or for importing on another computer.',
      onClick: handleExport,
      needsHistory: true
    },
    {
      label: 'Import',
      description: 'Import & merge Pomodoro history from an exported file.',
      onClick: handleImport
    },
    {
      label: 'Clear History',
      description: 'Permanently delete all Pomodoro history.',
      onClick: handleClearHistory,
      needsHistory: true
    }
  ];

  return (
    <div className="w-full">
      <div className="flex justify-between items-center mb-0.5">
        <h2 className="text-sm text-gray-700 dark:text-gray-300 font-normal">Your History</h2>
      </div>
      <div className="w-full border-b border-gray-200 dark:border-gray-800 mb-4"></div>

      <div className="space-y-2">
        {buttons.map(button => (
          <HistoryButton
            key={button.label}
            label={button.label}
            description={button.description}
            onClick={button.onClick}
            disabled={button.needsHistory && !hasHistory}
          />
        ))}
      </div>
    </div>
  );
};

export default HistoryExportImport;