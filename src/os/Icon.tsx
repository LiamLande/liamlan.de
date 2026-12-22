import { club } from '../site'
const art = {
  pdf: <><path d="M12 4h17l9 9v31H12z" fill="#fdfbf6" /><path d="M29 4l9 9h-9z" fill="#d9d2c4" /><path d="M12 29h26v10H12z" fill="#d8452e" /><path d="M17 17h14M17 21h16M17 25h11" stroke="#a9a294" strokeWidth="1.6" /></>,
  page: <><path d="M12 4h17l9 9v31H12z" fill="#fdfbf6" /><path d="M29 4l9 9h-9z" fill="#d9d2c4" /><path d="M17 19h14M17 24h16M17 29h16M17 34h11" stroke="#5a7d92" strokeWidth="1.8" /></>,
  folder: <><path d="M4 13a3 3 0 013-3h11l4 4h19a3 3 0 013 3v3H4z" fill="#3c86b4" /><rect x="4" y="17" width="40" height="24" rx="3" fill="#69b4dd" /><path d="M4 20a3 3 0 013-3h34a3 3 0 013 3v1H4z" fill="#8ccaea" /></>,
  files: <><rect x="3" y="3" width="42" height="42" rx="10" fill={club.black} /><path d="M10 17a2 2 0 012-2h8l3 3h13a2 2 0 012 2v13a2 2 0 01-2 2H12a2 2 0 01-2-2z" fill="#69b4dd" /><path d="M10 23h28v10a2 2 0 01-2 2H12a2 2 0 01-2-2z" fill="#a8d9f1" /></>,
  mail: <><rect x="3" y="3" width="42" height="42" rx="10" fill={club.green} /><rect x="10" y="15" width="28" height="19" rx="2" fill="#fdfbf6" /><path d="M11 16l13 10 13-10" fill="none" stroke={club.green} strokeWidth="2" /></>,
  oars: <><rect x="3" y="3" width="42" height="42" rx="10" fill={club.green} /><g stroke={club.black} strokeWidth="2.6" strokeLinecap="round"><path d="M12 36L32 16M36 36L16 16" /></g><path d="M30 13l5-3 3 3-3 5-3 1-3-3zM18 13l-5-3-3 3 3 5 3 1 3-3z" fill={club.yellow} /></>,
}
export type IconName = keyof typeof art
export const Icon = ({ name }: { name: IconName }) => <svg viewBox="0 0 48 48" className="icon" aria-hidden>{art[name]}</svg>
