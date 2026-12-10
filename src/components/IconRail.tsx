import { NavLink } from 'react-router-dom';
import type { NavItem } from '../app/nav';
import { NAV_GROUPS } from '../app/nav';

interface IconRailProps {
  badges: Partial<Record<'queue' | 'reviews' | 'weak', number>>;
}

/** The narrow icon navigation rail (File A `.rail`). */
export function IconRail({ badges }: IconRailProps) {
  return (
    <nav className="rail" aria-label="Primary">
      {NAV_GROUPS.map((group, gi) => (
        <div key={gi} style={{ display: 'contents' }}>
          {group.map((item: NavItem) => (
            <NavLink
              key={item.id}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `rbtn${isActive ? ' on' : ''}`}
              title={item.label}
              aria-label={item.label}
            >
              <u aria-hidden="true">{item.ico}</u>
              <s aria-hidden="true">{item.caption}</s>
              {item.badge && badges[item.badge] ? (
                <span className="b" aria-label={`${badges[item.badge]} pending`}>
                  {badges[item.badge]}
                </span>
              ) : null}
            </NavLink>
          ))}
          {gi < NAV_GROUPS.length - 1 ? <div className="sp" /> : null}
        </div>
      ))}
    </nav>
  );
}
