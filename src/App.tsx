import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { CzethPage } from '@/features/czeth-hr/CzethPage';
import { PipelineOverview } from '@/features/integration-hub/PipelineOverview';
import { QueueInspector } from '@/features/integration-hub/QueueInspector';
import { MappingTables } from '@/features/quickbooks-sync/MappingTables';
import { StagingTable } from '@/features/quickbooks-sync/StagingTable';
import { SyncDashboard } from '@/features/quickbooks-sync/SyncDashboard';
import { SIGNED_IN_USER } from '@/features/sap-core/dashboardData';
import { DashboardPage } from '@/features/sap-core/DashboardPage';
import { GanttPage, KanbanPage } from '@/features/sap-core/ProjectBoards';
import { RegisterPage } from '@/features/sap-core/RegisterPage';
import { integrationService } from '@/services/integrationService';
import { errorMessage } from '@/services/store';
import { Toaster } from '@/shared/components/toast';
import { Button, Card, EmptyState } from '@/shared/components/ui';
import { useRoute } from '@/shared/hooks';
import { Header } from '@/shared/layout/Header';
import { Logo } from '@/shared/layout/Logo';
import { trailFor } from '@/shared/layout/navigation';
import { Sidebar } from '@/shared/layout/Sidebar';
import type { ConnectionId } from '@/types/erp';

const PAGES: Record<string, () => ReactNode> = {
  dashboard: () => <DashboardPage />,
  hub: () => <PipelineOverview />,
  'hub/queue': () => <QueueInspector />,
  quickbooks: () => <SyncDashboard />,
  'quickbooks/mapping': () => <MappingTables />,
  'quickbooks/staging': () => <StagingTable />,
  czeth: () => <CzethPage />,
  kanban: () => <KanbanPage />,
  gantt: () => <GanttPage />,
};

const CONNECTIONS: ConnectionId[] = ['sap', 'quickbooks', 'czeth'];

class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  override state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <Card>
        <EmptyState title="This page could not be shown" hint={errorMessage(this.state.error)} />
      </Card>
    );
  }
}

/** Polls every connector while the workspace is open. */
function useHeartbeats() {
  useEffect(() => {
    const beat = () => {
      if (!document.hidden) for (const id of CONNECTIONS) void integrationService.ping(id);
    };
    const timer = setInterval(beat, 10_000);
    return () => clearInterval(timer);
  }, []);
}

function Workspace({ onSignOut }: { onSignOut: () => void }) {
  const route = useRoute();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  useHeartbeats();

  useEffect(() => {
    setMobileOpen(false);
    mainRef.current?.scrollTo(0, 0);
    document.title = `${trailFor(route).at(-1)} · EISSS`;
  }, [route]);

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar
        route={route}
        collapsed={collapsed}
        onCollapsedChange={setCollapsed}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header route={route} user={SIGNED_IN_USER} onMenu={() => setMobileOpen(true)} onSignOut={onSignOut} />
        <main ref={mainRef} className="scroll-slim flex-1 overflow-y-auto p-4 sm:p-5.5">
          <ErrorBoundary key={route}>{PAGES[route]?.() ?? <RegisterPage route={route} />}</ErrorBoundary>
        </main>
      </div>
    </div>
  );
}

export function App() {
  const [signedIn, setSignedIn] = useState(true);
  return (
    <>
      {signedIn ? (
        <Workspace onSignOut={() => setSignedIn(false)} />
      ) : (
        <div className="grid h-full place-items-center p-4">
          <Card className="flex w-full max-w-xs flex-col items-center gap-4 p-8">
            <Logo />
            <p className="text-sm text-muted">You are signed out.</p>
            <Button variant="primary" onClick={() => setSignedIn(true)}>
              Return to workspace
            </Button>
          </Card>
        </div>
      )}
      <Toaster />
    </>
  );
}
