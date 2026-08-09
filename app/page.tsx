import Link from "next/link";

export default function Home() {
  return <main className="home-shell">
    <nav className="home-nav"><Link className="home-brand" href="/"><b>E</b>ProjetoEllo</Link><div className="home-links"><a href="#escola">A escola</a><a href="#biblioteca">Biblioteca</a><Link className="home-login" href="/login">Login</Link></div></nav>
    <section className="home-hero"><div><span className="home-eyebrow">ESCOLA DJALMA MARINHO</span><h1>Biblioteca<br /><em>ProjetoEllo.</em></h1><p>Um espaço simples para apoiar a leitura, o aprendizado e a organização do acervo escolar.</p><Link className="home-primary" href="/login">Acessar <span>→</span></Link></div><div className="hero-art"><span>DM</span><i /><i /><i /></div></section>
    <section id="escola" className="home-info"><div><span className="home-eyebrow">SOBRE A ESCOLA</span><h2>Educação que aproxima pessoas e histórias.</h2></div><p>A Escola Djalma Marinho está em Nova Cruz, Rio Grande do Norte, na Rua Assis Chateaubriand.</p></section>
    <section id="biblioteca" className="home-library"><span className="home-eyebrow">BIBLIOTECA</span><h2>Um lugar para descobrir novos mundos.</h2><p>Livros, conhecimento e boas histórias para cada aluno.</p></section>
    <footer>ProjetoEllo <span>·</span> Escola Djalma Marinho <small>Nova Cruz–RN</small></footer>
  </main>;
}
