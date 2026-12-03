import { getActivity } from "../../../api/operations";
import { useApi } from "../../../hooks/useApi";
import { AsyncState } from "../../../components/AsyncState";
export function ActivityFeed() {
  const activity = useApi(getActivity, 15000);
  return <section className="panel"><h2>Activity feed</h2><AsyncState {...activity} retry={activity.reload} />
    {activity.data?.length === 0 && <p>No recorded activity.</p>}
    {activity.data?.slice(0, 10).map((item) => <p key={item.id}>{item.title} · {item.createdAt}</p>)}
  </section>;
}
