import { Link } from "react-router-dom";
import { getApprovals } from "../../../api/approvals";
import { useApi } from "../../../hooks/useApi";
import { AsyncState } from "../../../components/AsyncState";
export function GovernancePanel() {
  const approvals = useApi(getApprovals, 15000);
  return <section className="panel"><h2>Governance</h2><AsyncState {...approvals} retry={approvals.reload} />
    {approvals.data && <p>Pending approvals: {approvals.data.length}</p>}
    <Link to="/portal/approvals">Review approvals</Link></section>;
}
