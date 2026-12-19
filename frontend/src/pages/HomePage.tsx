import { ArrowDown, ArrowRight, ArrowUpRight, Check, Code2, Cloud, Layers3, Smartphone, Sparkles, Workflow } from "lucide-react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import HeroScene from "../components/HeroScene";
import { Reveal } from "../components/Reveal";
import { SectionHeading } from "../components/SectionHeading";
import { products, services, siteConfig } from "../data/site";
import { useCallback, useEffect, useState } from "react";
import type { PointerEvent } from "react";

const serviceIcons = [Code2, Smartphone, Cloud, Workflow];

export default function HomePage() {
  const [activeService, setActiveService] = useState(0);
  const selectFromPointer = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest(".hero-service-tabs")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
    const y = (event.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;
    if (Math.abs(x) > Math.abs(y)) setActiveService(x >= 0 ? 0 : 1);
    else setActiveService(y < 0 ? 2 : 3);
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") setActiveService(v => (v + 1) % services.length);
      if (event.key === "ArrowLeft") setActiveService(v => (v + services.length - 1) % services.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const service = services[activeService];
  return (
    <>
      <Helmet><title>Prime Logic | {siteConfig.tagline}</title><meta name="description" content="Prime Logic engineers modern software, web platforms, mobile applications and cloud solutions for ambitious businesses." /></Helmet>
      <section className="hero-section">
        <div className="hero-grid-bg" />
        <div className="hero-container">
          <div className="hero-copy">
            <motion.div className="hero-kicker" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6 }}>
              <span className="kicker-dot" /> INDEPENDENT DIGITAL ENGINEERING COMPANY
            </motion.div>
            <motion.h1 initial={{ opacity: 0, y: 25 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .75, delay: .08 }}>
              Building <span className="gradient-text">Tomorrow's</span><br />Digital World<span className="blue-period">.</span>
            </motion.h1>
            <motion.p className="hero-description" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, delay: .18 }}>
              We design, engineer and deliver digital products that help businesses move forward — from powerful software to dependable cloud solutions.
            </motion.p>
            <motion.div className="hero-actions" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, delay: .28 }}>
              <Link to="/contact" className="button button-primary">Start a project <ArrowUpRight size={17} /></Link>
              <Link to="/products" className="button button-ghost">Explore products <ArrowRight size={17} /></Link>
            </motion.div>
            <div className="hero-proof"><span className="proof-line" /><span>Practical technology. Built with purpose.</span></div>
          </div>
          <div className="hero-visual" onPointerMove={selectFromPointer} onWheel={(event) => { if (Math.abs(event.deltaY) > 8) setActiveService(v => (v + (event.deltaY > 0 ? 1 : services.length - 1)) % services.length); }} aria-label="Interactive Prime Logic services sphere. Move your pointer or use the service selector to explore." ><HeroScene activeIndex={activeService} /><div className="visual-glow" /><div className="floating-chip chip-one"><span className="chip-icon"><Layers3 size={15}/></span><span><b>Digital systems</b><small>Designed to scale</small></span></div><div className="floating-chip chip-two"><span className="chip-icon"><Sparkles size={15}/></span><span><b>Built for what's next</b><small>Ideas into impact</small></span></div><div className="hero-service-display" aria-live="polite"><span className="hero-service-kicker">EXPLORE OUR CAPABILITIES</span><strong>{service.title}</strong><p>{service.description}</p><Link to="/services" className="hero-service-link">Explore service <ArrowUpRight size={14}/></Link></div><div className="hero-service-tabs" role="tablist" aria-label="Prime Logic services">{services.map((item, index) => <button key={item.number} type="button" role="tab" aria-selected={activeService === index} className={activeService === index ? "active" : ""} onPointerEnter={() => setActiveService(index)} onClick={() => setActiveService(index)}>{item.title}</button>)}</div><div className="visual-index">PL / 001 <span>— DIGITAL ENGINEERING</span></div></div>
        </div>
        <a href="#intro" className="scroll-cue"><span>SCROLL TO EXPLORE</span><ArrowDown size={15}/></a>
        <div className="hero-bottom-line" />
      </section>

      <section id="intro" className="intro-section section-pad">
        <div className="intro-number">01 <span>/ WHO WE ARE</span></div>
        <Reveal className="intro-content"><p className="intro-statement">Technology should do more than work. It should <span>move your business forward.</span></p><div className="intro-bottom"><p>Prime Logic is an information technology brand focused on creating useful software, digital experiences and infrastructure for the real world. We combine clear thinking with hands-on engineering to turn complex requirements into dependable solutions.</p><Link to="/about" className="text-link">Get to know us <ArrowUpRight size={16}/></Link></div></Reveal>
      </section>

      <section className="services-section section-pad">
        <div className="container">
          <Reveal><SectionHeading eyebrow="WHAT WE DO" title={<>Technology for <span className="gradient-text">real progress.</span></>} description="From the first idea to the systems that power your operations, we bring the right technology and expertise together." action={<Link className="text-link" to="/services">All services <ArrowUpRight size={16}/></Link>} /></Reveal>
          <div className="service-grid">
            {services.map((service, index) => { const Icon = serviceIcons[index]; return <Reveal key={service.number} delay={index * .08}><Link to="/services" className="service-card"><div className="service-card-top"><span>{service.number}</span><Icon size={22}/></div><h3>{service.title}</h3><p>{service.description}</p><div className="tag-row">{service.tags.map(tag => <span key={tag}>{tag}</span>)}</div><span className="card-arrow"><ArrowUpRight size={18}/></span></Link></Reveal>; })}
          </div>
        </div>
      </section>

      <section className="products-section section-pad">
        <div className="container">
          <Reveal><SectionHeading eyebrow="OUR PRODUCTS" title={<>Software with a <span className="gradient-text">purpose.</span></>} description="Focused digital products built to solve operational challenges and create better experiences." action={<Link className="text-link" to="/products">View products <ArrowUpRight size={16}/></Link>} /></Reveal>
          <div className="product-grid">
            {products.map((product, index) => <Reveal key={product.name} delay={index * .1}><Link to="/products" className={`product-card product-card-${index + 1}`}><div className="product-art"><div className="product-art-orbit" /><span>{product.initials}</span><small>PRIME LOGIC / PRODUCT</small></div><div className="product-info"><div className="product-meta"><span>{product.category}</span><span className="product-status">{product.status}</span></div><h3>{product.name}</h3><p>{product.description}</p><span className="product-link">Discover product <ArrowUpRight size={16}/></span></div></Link></Reveal>)}
          </div>
        </div>
      </section>

      <section className="projects-section section-pad">
        <div className="container">
          <Reveal><SectionHeading eyebrow="SELECTED PROJECTS" title={<>Built for <span className="gradient-text">real operations.</span></>} description="A look at the platforms and products being engineered by Prime Logic." action={<Link className="text-link" to="/projects">Explore projects <ArrowUpRight size={16}/></Link>} /></Reveal>
          <div className="home-project-grid">
            <Reveal><article className="home-project-card"><div className="home-project-art project-hotel"><span>GL</span><small>HOSPITALITY PLATFORM</small></div><div className="home-project-copy"><span className="eyebrow"><i/> HOTEL TECHNOLOGY</span><h3>Grand Lumiere Hotel PMS</h3><p>A connected hotel platform combining reservations, front-desk operations, a guest-facing website and mobile booking experience.</p><Link to="/projects" className="text-link">View project <ArrowUpRight size={15}/></Link></div></article></Reveal>
            <Reveal delay={.1}><article className="home-project-card"><div className="home-project-art project-hosting"><span>HP</span><small>HOSTING INFRASTRUCTURE</small></div><div className="home-project-copy"><span className="eyebrow"><i/> INFRASTRUCTURE</span><h3>HostPanel</h3><p>A practical hosting control panel for managing websites, application runtimes, databases and deployments.</p><Link to="/projects" className="text-link">View project <ArrowUpRight size={15}/></Link></div></article></Reveal>
          </div>
        </div>
      </section>

      <section className="approach-section section-pad">
        <div className="container approach-layout">
          <Reveal><div className="approach-visual"><div className="approach-orbit orbit-a" /><div className="approach-orbit orbit-b" /><div className="approach-core"><span>PL</span><small>ENGINEERED WITH INTENT</small></div><div className="approach-label label-a">IDEAS</div><div className="approach-label label-b">ENGINEERING</div><div className="approach-label label-c">IMPACT</div></div></Reveal>
          <Reveal delay={.12}><div className="approach-copy"><span className="eyebrow"><i/> HOW WE THINK</span><h2>Good technology starts with <span className="gradient-text">understanding.</span></h2><p>We listen first, understand the problem, and then choose the right tools. Our focus is on solutions that are useful, maintainable and ready for the next stage of your business.</p><ul className="check-list"><li><Check size={17}/> Clear scope and practical delivery</li><li><Check size={17}/> Modern, maintainable technology</li><li><Check size={17}/> Reliable support and iteration</li></ul><Link to="/about" className="button button-outline">Our approach <ArrowUpRight size={16}/></Link></div></Reveal>
        </div>
      </section>

      <section className="cta-section">
        <div className="cta-glow" /><div className="container cta-inner"><Reveal><span className="eyebrow"><i/> HAVE AN IDEA?</span><h2>Let's build something<br/><span className="gradient-text">that moves you forward.</span></h2><p>Tell us what you're working on. We'll help you find a practical way to make it real.</p><Link to="/contact" className="button button-primary">Start a conversation <ArrowUpRight size={17}/></Link></Reveal><div className="cta-mark">PL<span>.</span></div></div>
      </section>
    </>
  );
}
