const paths = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  rooms: 'M3 20v-8m18 8v-5a2 2 0 0 0-2-2H3m3 0V8h4a2 2 0 0 1 2 2v3m0 0V8h6a2 2 0 0 1 2 2v3M3 17h18',
  stay: 'M12 4h7a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-7m-8-8h11m-4-4 4 4-4 4',
  clients: 'M15 20v-2a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v2m16 0v-2a3 3 0 0 0-3-3m-4-6a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zm3-3.4a3.5 3.5 0 0 1 0 6.8',
  settings: 'M4 7h16M4 17h16M9 4v6m6 4v6',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm3-2v4m8-4v4M3 10h18',
  arrow: 'M5 12h14m-5-5 5 5-5 5',
  chevronLeft: 'm15 6-6 6 6 6',
  chevronRight: 'm9 6 6 6-6 6',
  checkout: 'M12 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h7m-1-8h10m-4-4 4 4-4 4',
  search: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0zm-1.5 4.5L20 20',
};

export default function Icon({ name, className }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20"
      className={className} fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
