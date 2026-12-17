import type { ReactNode } from 'react';
import { ArrowRight, Box, ChevronRight, type LucideIcon } from 'lucide-react';
import { formatItemQuantity, type Item } from '../domain/catalog';
import { href } from '../lib/navigation';
import { ItemArt } from './Visuals';
export function LinkButton({
  to,
  children,
  secondary = false,
}: {
  to: string;
  children: ReactNode;
  secondary?: boolean;
}) {
  return (
    <a className={`button ${secondary ? 'secondary' : ''}`} href={href(to)}>
      {children}
      <ArrowRight size={16} />
    </a>
  );
}

export function Empty({
  icon: Icon = Box,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={30} strokeWidth={1.3} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  );
}

export function PageIntro({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-intro">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}

export function AmountRow({ item, quantity }: { item: Item; quantity: number }) {
  return (
    <a className="amount-row" href={href(`objets/${item.id}`)}>
      <ItemArt symbol={item.symbol} small />
      <span>
        <strong>{item.name}</strong>
        <small>{item.category}</small>
      </span>
      <b>{formatItemQuantity(quantity, item)}</b>
      <ChevronRight size={15} />
    </a>
  );
}
