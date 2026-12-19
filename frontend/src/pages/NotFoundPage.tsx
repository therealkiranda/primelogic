import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export default function NotFoundPage() {
  return <section className="not-found"><span className="eyebrow"><i/> 404 / PAGE NOT FOUND</span><h1>This page went<br/><span className="gradient-text">off the grid.</span></h1><p>The page you're looking for doesn't exist or may have moved.</p><Link className="button button-primary" to="/"><ArrowLeft size={16}/> Back to homepage</Link></section>;
}
