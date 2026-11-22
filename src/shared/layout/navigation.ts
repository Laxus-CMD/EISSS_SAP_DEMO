import {
  Activity,
  Bell,
  BookOpenCheck,
  Box,
  CalendarCheck2,
  ChartColumn,
  ClipboardList,
  Columns3,
  Database,
  Fingerprint,
  Folder,
  LayoutDashboard,
  NotebookText,
  PhilippinePeso,
  SquareCheckBig,
  Users,
  Wallet,
  WalletCards,
  type LucideIcon,
} from 'lucide-react';

export interface NavLeaf {
  label: string;
  route: string;
}
export interface NavItem {
  label: string;
  icon: LucideIcon;
  route?: string;
  children?: NavLeaf[];
}
export interface NavSection {
  title: string;
  items: NavItem[];
}

const leaf = (label: string, route: string): NavLeaf => ({ label, route });

export const NAVIGATION: NavSection[] = [
  {
    title: 'Workspace',
    items: [
      { label: 'Dashboard', icon: LayoutDashboard, route: 'dashboard' },
      { label: 'My Tasks', icon: SquareCheckBig, route: 'my-tasks' },
      { label: 'Notifications', icon: Bell, children: [leaf('For Approval - Cost Entries', 'cost-approvals')] },
    ],
  },
  {
    title: 'SAP Integration',
    items: [
      {
        label: 'Integration Hub',
        icon: Activity,
        children: [leaf('Pipeline Overview', 'hub'), leaf('Queue & DLQ Inspector', 'hub/queue')],
      },
      {
        label: 'QuickBooks Sync',
        icon: BookOpenCheck,
        children: [
          leaf('Sync Dashboard', 'quickbooks'),
          leaf('Account & Tax Mapping', 'quickbooks/mapping'),
          leaf('Staging & Validation', 'quickbooks/staging'),
        ],
      },
      { label: 'Czeth HR & Time', icon: Fingerprint, route: 'czeth' },
    ],
  },
  {
    title: 'Execution',
    items: [
      {
        label: 'Projects',
        icon: Folder,
        children: [
          leaf('Add/Edit Projects', 'projects'),
          leaf('Project Tasks', 'project-tasks'),
          leaf('Cost Entries', 'cost-entries'),
        ],
      },
      {
        label: 'Procurement',
        icon: Wallet,
        children: [leaf('Purchase Requisitions', 'purchase-requisitions'), leaf('Purchase Orders', 'purchase-orders')],
      },
      {
        label: 'Finance',
        icon: WalletCards,
        children: [
          leaf('Request for Payment', 'payment-requests'),
          leaf('Cash Advances', 'cash-advances'),
          leaf('Project Milestones', 'milestones'),
        ],
      },
      { label: 'Kanban', icon: Columns3, route: 'kanban' },
      { label: 'Gantt', icon: CalendarCheck2, route: 'gantt' },
    ],
  },
  {
    title: 'Materials',
    items: [
      { label: 'Material Requests', icon: Box, route: 'material-requests' },
      { label: 'Project Material Usages', icon: ClipboardList, route: 'material-usages' },
    ],
  },
  {
    title: 'Reports',
    items: [
      { label: 'Project Comparison Reports', icon: NotebookText, route: 'project-comparison' },
      { label: 'Variance Reports', icon: ChartColumn, route: 'variance-reports' },
      { label: 'Sales Reports', icon: PhilippinePeso, route: 'sales-reports' },
    ],
  },
  {
    title: 'Settings',
    items: [
      {
        label: 'Manage User',
        icon: Users,
        children: [leaf('Add/Edit Users', 'users'), leaf('Roles & Permissions', 'roles')],
      },
      {
        label: 'Pre Data Setup',
        icon: Database,
        children: [
          leaf('Cost Centers', 'cost-centers'),
          leaf('Work Order Categories', 'work-order-categories'),
          leaf('Work Order Accounts', 'work-order-accounts'),
          leaf('Chart of Accounts', 'chart-of-accounts'),
          leaf('Customers', 'customers'),
          leaf('Vendors', 'vendors'),
          leaf('Employees', 'employees'),
        ],
      },
    ],
  },
];

/** Breadcrumb labels for a route: parent first, page last. */
export function trailFor(route: string): string[] {
  for (const section of NAVIGATION) {
    for (const item of section.items) {
      if (item.route === route) return [item.label];
      const child = item.children?.find((entry) => entry.route === route);
      if (child) return [item.label, child.label];
    }
  }
  return ['Page not found'];
}
