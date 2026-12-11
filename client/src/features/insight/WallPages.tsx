import { useParams } from 'react-router';
import { EmptyState, QueryView } from '@/components/ui/Feedback';
import { useBoot } from '@/lib/boot';
import { usePublicWall, useWall } from './insightApi';
import { WallScreen } from './WallScreen';

/** /wall for signed-in Owner, Admins and Leads. */
export function WallPage() {
  const wall = useWall();
  const boot = useBoot();
  return (
    <QueryView query={wall}>
      {(data) => (
        <div className="-mx-4 -my-5 sm:-mx-6 lg:-mx-8 lg:-my-7">
          <WallScreen data={data} companyName={boot.settings.name} />
        </div>
      )}
    </QueryView>
  );
}

/** /wall/:token for a TV that is not signed in (WALL-02). */
export function PublicWallPage() {
  const { token = '' } = useParams();
  const wall = usePublicWall(token);
  if (wall.isError)
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <EmptyState title="This wall link no longer works">Ask an Admin for a new link.</EmptyState>
      </div>
    );
  return <QueryView query={wall}>{(data) => <WallScreen data={data} companyName="GeekOS" />}</QueryView>;
}
