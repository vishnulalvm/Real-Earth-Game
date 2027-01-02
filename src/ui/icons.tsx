/** Thin white line symbols, drawn for this page. 24 x 24. */
import type { ReactNode } from 'react'
const Svg = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
export const Locate = () => <Svg><circle cx="12" cy="12" r="6.2" /><path d="M12 2.6v3.2M12 18.2v3.2M2.6 12h3.2M18.2 12h3.2" /><circle className="core" cx="12" cy="12" r="2.1" fill="currentColor" stroke="none" /></Svg>
export const Plus = () => <Svg><path d="M12 6v12M6 12h12" /></Svg>
export const Minus = () => <Svg><path d="M6 12h12" /></Svg>
export const Needle = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2 15 12H9z" fill="#ff6a5c" /><path d="M12 20.8 9 12h6z" fill="#f3f5f7" /></svg>
export const View = () => <Svg><circle cx="12" cy="5.6" r="2.3" /><path d="M8.4 14.6V12a3.6 3.6 0 0 1 7.2 0v2.6h-1.5V21h-4.2v-6.4z" /></Svg>
/** From high above: a small drone with its four rotors. */
export const Above = () => <Svg><circle cx="6.2" cy="6.2" r="2.7" /><circle cx="17.8" cy="6.2" r="2.7" /><circle cx="6.2" cy="17.8" r="2.7" /><circle cx="17.8" cy="17.8" r="2.7" /><path d="m8.1 8.1 2 2M15.900 8.100l-2 2M8.100 15.900l2-2M15.900 15.900l-2-2" /><rect x="9.900" y="9.900" width="4.200" height="4.200" rx="1.200" /></Svg>
export const Eye = () => <Svg><path d="M2.800 12C5 8 8.200 6 12 6s7 2 9.200 6c-2.200 4-5.400 6-9.200 6s-7-2-9.200-6z" /><circle cx="12" cy="12" r="2.700" /></Svg>
export const Full = () => <Svg><path d="M4.500 9V4.500H9M15 4.500h4.500V9M19.500 15v4.500H15M9 19.500H4.500V15" /></Svg>
export const Small = () => <Svg><path d="M9 4.500V9H4.500M19.500 9H15V4.500M15 19.500V15h4.500M4.500 15H9v4.500" /></Svg>
export const Box = () => <Svg><path d="m12 3.500 7.500 4.200v8.600L12 20.500l-7.500-4.200V7.700z" /><path d="M4.500 7.700 12 12l7.500-4.300M12 12v8.500" /></Svg>
export const Menu = () => <Svg><path d="M5 8.5h14M5 15.5h14" /></Svg>
export const Close = () => <Svg><path d="m7 7 10 10M17 7 7 17" /></Svg>
export const Back = () => <Svg><path d="m14.5 6-6 6 6 6" /></Svg>
export const Lock = () => <Svg><rect x="5.500" y="11" width="13" height="9" rx="2" /><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 14.500v2" /></Svg>
export const Globe = () => <Svg><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17" /></Svg>
export const Pin = () => <Svg><path d="M12 21c4.5-4.9 6.5-8.2 6.5-11a6.5 6.5 0 0 0-13 0c0 2.8 2 6.1 6.5 11z" /><circle cx="12" cy="10" r="2.3" /></Svg>
export const Tune = () => <Svg><path d="M4 8h9M17.5 8H20M4 16h2.5M11 16h9" /><circle cx="15.2" cy="8" r="2.2" /><circle cx="8.7" cy="16" r="2.2" /></Svg>
export const Heart = () => <Svg><path d="M12 19.5C6.5 15.8 4 12.9 4 9.7A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 8 1.7c0 3.2-2.5 6.1-8 9.8z" /></Svg>
export const Jeep = () => <Svg><path d="M3 16.5v-4.6h3.6L8.8 7.500h7.100l1.200 4.400H21v4.600h-1.600M15.200 16.500H8.800M3 16.500h1.200" /><path d="M6.600 11.900h10.500M12.300 7.500v4.400" /><circle cx="6.500" cy="16.700" r="2.200" /><circle cx="17.400" cy="16.700" r="2.200" /></Svg>
export const Bike = () => <Svg><circle cx="5.8" cy="16" r="3.30" /><circle cx="18.20" cy="16" r="3.30" /><path d="M5.800 16 9 10.500h6l-2.500 5.500H9.500L7.500 9.800M5.800 9.800h3.400M18.200 16l-3-9h-2.400M15 10.500l3-1.20" /></Svg>
export const Out = () => <Svg><path d="M13.500 5H6.500v14h7M10.500 12H20M16.500 8.500 20 12l-3.500 3.500" /></Svg>
export const Star = () => <Svg><path d="m12 4.200 2.400 4.900 5.400.8-3.900 3.800.9 5.400-4.800-2.600-4.800 2.600.9-5.400-3.900-3.800 5.400-.8z" /></Svg>
export const Medal = () => <Svg><path d="m8.800 13.800-1.800 6.700 3-1 2 2 2-2 3 1-1.800-6.700" /><circle cx="12" cy="9" r="5.800" /><circle cx="12" cy="9" r="2.200" /></Svg>
export const Friends = () => <Svg><circle cx="9" cy="8.2" r="3" /><path d="M3.500 19v-1.200A5.500 5.500 0 0 1 9 12.800a5.500 5.500 0 0 1 5.500 5V19" /><path d="M15.500 5.500a3 3 0 0 1 0 5.400M17.200 13.300a5.500 5.500 0 0 1 3.300 4.500V19" /></Svg>
export const Info = () => <Svg><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8v.1" /></Svg>

const cloud = 'M7.5 17.5h9a3.7 3.7 0 0 0 .5-7.4 5.2 5.2 0 0 0-9.9-1A4.3 4.3 0 0 0 7.5 17.5z'
/** Weather symbols that move a little: the sun turns, the rain falls. */
export function Weather({ symbol }: { symbol: string }) {
  const rays = <g className="rays"><path d="M12 2.8v2.2M12 19v2.2M2.8 12H5M19 12h2.2M5.5 5.5 7 7M17 17l1.5 1.5M18.5 5.5 17 7M7 17l-1.5 1.5" /></g>
  if (symbol === 'sun') return <Svg>{rays}<circle cx="12" cy="12" r="4" /></Svg>
  if (symbol === 'moon') return <Svg><path d="M18.5 14.5A7.5 7.5 0 0 1 9.5 5.5a7.5 7.5 0 1 0 9 9z" /></Svg>
  if (symbol === 'mist') return <Svg><path className="drift" d="M4 9h13M7 13h13M4 17h11" /></Svg>
  // the flakes fall like the drops, only slower
  if (symbol === 'snow') return <Svg><g transform="translate(0 -3)"><path className="drift" d={cloud} /></g><g className="drops">{[8.6, 12.4, 16.2].map((x, i) => <path key={x} style={{ animationDuration: '2.8s', animationDelay: `${-0.9 * i}s` }} d={`M${x - 1.2} 18.6h2.4M${x - 0.6} 17.560l1.2 2.080M${x + 0.6} 17.560l-1.2 2.080`} strokeWidth="1.1" />)}</g></Svg>
  const wet = symbol === 'rain' || symbol === 'storm'
  return <Svg><g transform={wet ? 'translate(0 -3)' : undefined}><path className="drift" d={cloud} /></g>{wet && <g className="drops"><path d="m9 17-1 3M13 17l-1 3M17 17l-1 3" /></g>}{symbol === 'storm' && <path className="bolt" d="m12.5 13-2 3.5h3l-2 3.5" />}</Svg>
}
/** A toy gun from the side, with what flies out of it. */
export const Shoot = () => <Svg><path d="M3.200 8h12.600v3.800H10l-.7 2.600H7.600L6.400 18.600H3.400L4.600 11.800 3.200 10.600zM10 11.800c.2 1.600-.1 2.400-.7 2.600" /><path d="M18.600 9.900h2.600M18.200 7l1.800-1.300M18.200 12.800l1.800 1.300" /></Svg>
/** A cartridge that flies: this one fires. */
export const Fire = () => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 8.200h6.200c3 0 5.100 1.700 6.300 3.800-1.200 2.100-3.300 3.800-6.300 3.800H9zM5.600 8.200h2v7.600h-2z" /><path d="M1.800 10h2.200M1 12h3M1.800 14h2.200" stroke="currentColor" strokeWidth="1.300" strokeLinecap="round" /></svg>
/** The cross that one sees through a scope. */
export const Scope = () => <Svg><circle cx="12" cy="12" r="7.500" /><path d="M12 2v6.500M12 15.500V22M2 12h6.500M15.500 12H22" /><circle cx="12" cy="12" r=".6" fill="currentColor" /></Svg>
/** A bag for the back. */
export const Bag = () => <Svg><path d="M6 10.500a6 6 0 0 1 12 0V19a1.800 1.800 0 0 1-1.800 1.800H7.800A1.800 1.800 0 0 1 6 19zM9.500 5V4a1.500 1.500 0 0 1 1.500-1.500h2A1.500 1.500 0 0 1 14.500 4v1M9 20.500V15.500h6v5M9.500 10.500h5" /></Svg>
/** Down onto the ground. */
export const PutDown = () => <Svg><path d="M12 4v10.500M7.800 10.500l4.200 4.200 4.200-4.200M4.500 19.500h15" /></Svg>
/** A helicopter from the side. */
export const Fly = () => <Svg><path d="M3 5.500h16M11 5.500v3M5.500 13.500c0-3 2.500-5 5.500-5h1.500c2 0 3.500 1.500 4 3l5-1M20.500 8v4.500M5.500 13.500c0 1.800 1.400 3 3.200 3h4.800c2.500 0 3.600-2 3.600-4.500M5 19.800h11.500M8.500 16.500v3.300M13 16.500v3.300M11 8.500v4.500H5.600" /></Svg>
/** Up, and turned around: down. */
export const Rise = () => <Svg><path d="M5 12.500l7-7 7 7M5 19l7-7 7 7" strokeWidth="2.200" /></Svg>
/* For the thumbs */
/** People, drawn stronger than the other signs: one sees them from the corner of the eye. */
const Body = ({ head: [x, y], children, ground }: { head: [number, number]; children: string; ground?: string }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx={x} cy={y} r="2.3" fill="currentColor" stroke="none" /><path d={children} />{ground && <path d={ground} strokeWidth="1.4" opacity=".7" />}</svg>
export const Jump = () => <Body head={[12.4, 4.6]} ground="M6.500 21.600h3M12 21.600h5.500">{'M12 8.800 11.400 13l4 1.400-1 3.800M11.400 13l-3.200 2.200-3.400-1M12 8.800l4 .2 2.800-3.600M12 8.800 8 8.600 5.400 5.600'}</Body>
export const Run = () => <Body head={[15.2, 4.2]}>{'M13.400 8.200 10.800 13.200l3.800 2.400-1 5M10.800 13.200 8.800 17.200l-5 .2M13.400 8.200l3.200 3.200 3.200-1M13.400 8.200 9 8.200 6.800 11.400'}</Body>
export const Wave = () => <Body head={[11, 5.6]}>{'M11 9.800v5.600L8.800 21M11 15.400l2.400 5.600M11 10 7.600 13.800M11 10l4.600-1.400L17.400 4M20 3.600l1.200 1.600M14.400 2.600 13.800 1.200'}</Body>
export const Point = () => <Body head={[8, 4.8]}>{'M8 9v6L5.800 21M8 15l2.400 6M8 9.400 5 13.400M8 9.200h11.400M16.600 6.600l2.800 2.600-2.800 2.600'}</Body>
export const Clap = () => <Body head={[12, 5.2]}>{'M12 9.200v6.200L9.800 21M12 15.400l2.200 5.600M12 9.600 7.800 12l2.800 1.400M12 9.600l4.200 2.400-2.800 1.400M4 8.600l1.800.8M20 8.600l-1.800.8'}</Body>
export const Dance = () => <Body head={[12.400, 5]}>{'M12 9.200 11 14.600l-3.600 2 .8 4.200M11 14.600l4 2.200L14.200 21M12 9.400 7.400 8.200 6.400 3.800M12 9.400l5-.2L19 4.800'}</Body>
export const Sit = () => <Body head={[12, 6]} ground="M4 21.400h16">{'M12 10v6M12 16 6.200 15.800 15 19M12 16l5.800-.2L9 19M12 10.400 7.200 14.600M12 10.400l4.800 4.200'}</Body>
/** One sits on the seat of a vehicle. */
export const Seat = () => <Body head={[9.6, 4.4]}>{'M9.800 9l1.200 5h5.600l2 5.200M4.600 8.400l2.200 9.800h6.400'}</Body>
export const Lie = () => <Body head={[19, 9.8]} ground="M2.500 20.400h19">{'M15.600 12.400 9 15l-6.400 1.600M15.600 12.400l.6 4.400h4M9 15l-2.400-2.200-3 .6'}</Body>
export const Stand = () => <Body head={[12, 4.2]} ground="M6.500 22h11">{'M12 8.400v5.200L9.800 19.400M12 13.600l2.200 5.800M12 8.600 8.600 12.600M12 8.600l3.400 4'}</Body>
/** Points up. phone.css turns it. */
export const Arrow = () => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3.400 20 11.600h-4.400V20H8.400v-8.400H4z" /></svg>
/** The four ways of the joystick. */
export const Ways = () => <svg className="ways" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m45 11 5-4 5 4M45 89l5 4 5-4M11 45l-4 5 4 5M89 45l4 5-4 5" /></svg>
/** As on the dashboard of a car. */
export const Brake = () => <Svg><circle cx="12" cy="12" r="5.600" /><path d="M4.900 6.600a9 9 0 0 0 0 10.800M19.100 6.600a9 9 0 0 1 0 10.800M12 9.200v3.400M12 14.900v.1" /></Svg>
export const Horn = () => <Svg><path d="M4 10.200h3.600L15 6v12l-7.400-4.200H4zM18 9.200c1.400 1.700 1.400 3.900 0 5.600" /></Svg>
export const Lamp = () => <Svg><path d="M12.500 6.500H10a5.500 5.500 0 0 0 0 11h2.500zM16.500 8h4M16.500 12h4M16.500 16h4" /></Svg>
/** Back on its wheels. */
export const Lift = () => <Svg><path d="M6.200 9.600a6.500 6.500 0 1 1-.6 4.300M5.600 5.400v4.400H10" /></Svg>
/** A phone that is turned onto its side. */
export const Turn = () => <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><g className="held"><rect x="21" y="11" width="22" height="42" rx="4" /><path d="M29.500 48.500h5" /></g></svg>
