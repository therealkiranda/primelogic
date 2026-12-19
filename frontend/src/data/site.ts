export const siteConfig = {
  name: "Prime Logic",
  legalName: "Divine Skill Development Hub Pvt. Ltd.",
  tagline: "Building Tomorrow's Digital World.",
  email: import.meta.env.VITE_CONTACT_EMAIL || "info@primelogic.com.np",
  domain: "www.primelogic.com.np"
};

export const navigation = [
  { label: "Home", href: "/" },
  { label: "Products", href: "/products" },
  { label: "Services", href: "/services" },
  { label: "Solutions", href: "/solutions" },
  { label: "Projects", href: "/projects" },
  { label: "About", href: "/about" }
];

export const services = [
  { number: "01", title: "Web Design & Development", description: "Professional, responsive websites and custom web platforms designed to turn visitors into customers and support daily business operations.", tags: ["UI/UX", "React", "Laravel"] },
  { number: "02", title: "Web Hosting & Cloud", description: "Fast, secure and dependable website hosting, server management, cloud infrastructure and deployment support.", tags: ["Web Hosting", "AWS", "DevOps"] },
  { number: "03", title: "Mobile App Development", description: "Modern Android and iOS applications that connect your services with customers wherever they are.", tags: ["Android", "iOS", "React Native"] },
  { number: "04", title: "Social Media Marketing", description: "Practical social media campaigns, content and digital promotion that help businesses build awareness and reach customers.", tags: ["Campaigns", "Content", "Advertising"] }
];

export const products = [
  { name: "Hotel Management System", category: "Hospitality", description: "A connected platform for hotel operations, reservations and guest experiences.", status: "Featured", initials: "HMS" },
  { name: "Business Platforms", category: "Business software", description: "Purpose-built digital systems that simplify complex business workflows.", status: "Coming soon", initials: "BP" },
  { name: "Cloud & Hosting", category: "Infrastructure", description: "Managed infrastructure options designed for dependable online operations.", status: "Explore", initials: "CL" }
];
