"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

const DEFAULT_API = "https://project-ello.vercel.app";

type User = { id: number; nome: string; login: string; cargos: string[]; ativo?: boolean };
type Student = { id: number; matricula: string; nome: string; turma: string; telefone: string };
type Book = { id: number; cdu: string; titulo: string; autor: string | null; editora: string | null; data_publicacao: string | null; edicao: string | null; colecao_serie: string | null; numero_paginas: number | null; estoque: number };
type Section = "inicio" | "alunos" | "livros" | "emprestimos" | "analytics" | "importar" | "usuarios" | "limpeza";
type Loan = { id: number; aluno: { id: number; matricula: string; nome: string; turma: string; telefone: string }; livro: { id: number; titulo: string; autor: string | null; estoque: number }; data_emprestimo: string; data_prevista: string; data_devolucao: string | null; status: "ativo" | "atrasado" | "devolvido" };
type LibraryAnalytics = { periodo: { data_inicio: string | null; data_fim: string | null }; resumo: { emprestimos: number; ativos: number; devolvidos: number; atrasados: number }; turmas: { turma: string; quantidade: number }[]; alunos: { id: number; nome: string; matricula: string; turma: string; quantidade: number }[]; livros: { id: number; titulo: string; autor: string | null; quantidade: number }[] };

const emptyStudent = { matricula: "", nome: "", turma: "", telefone: "" };
const emptyBook = { cdu: "", titulo: "", autor: "", editora: "", data_publicacao: "", edicao: "", colecao_serie: "", numero_paginas: "", confirmar_duplicado: false };
const emptyUser = { nome: "", login: "", senha: "", cargos: ["biblioteca"] };
const emptyLoan = { aluno_id: "", livro_id: "", data_prevista: "", novo_aluno: false, matricula: "", nome: "", turma: "", telefone: "" };

function prettyError(value: unknown) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "detail" in value) {
    const detail = (value as { detail: unknown }).detail;
    return typeof detail === "string" ? detail : JSON.stringify(detail);
  }
  return "A requisição falhou.";
}

export default function Home() {
  const pathname = usePathname();
  const router = useRouter();
  const [apiUrl, setApiUrl] = useState(DEFAULT_API);
  const [token, setToken] = useState("");
  const [authReady, setAuthReady] = useState(false);
  const [me, setMe] = useState<User | null>(null);
  const [section, setSection] = useState<Section>("inicio");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [alive, setAlive] = useState<"checking" | "online" | "offline">("checking");
  const [students, setStudents] = useState<Student[]>([]);
  const [studentForm, setStudentForm] = useState(emptyStudent);
  const [editingStudent, setEditingStudent] = useState<number | null>(null);
  const [studentSearch, setStudentSearch] = useState("");
  const [books, setBooks] = useState<Book[]>([]);
  const [bookForm, setBookForm] = useState(emptyBook);
  const [editingBook, setEditingBook] = useState<number | null>(null);
  const [bookSearch, setBookSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [csv, setCsv] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [userForm, setUserForm] = useState(emptyUser);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loanForm, setLoanForm] = useState(emptyLoan);
  const [analytics, setAnalytics] = useState<LibraryAnalytics | null>(null);

  useEffect(() => {
    const savedApi = localStorage.getItem("ello-api-url");
    if (savedApi) setApiUrl(savedApi);
  }, []);

  useEffect(() => {
    if (pathname === "/login") { setAuthReady(true); return; }
    const savedToken = sessionStorage.getItem("ello-token");
    if (savedToken) setToken(savedToken);
    setAuthReady(true);
  }, [pathname]);

  useEffect(() => {
    const routeSections: Record<string, Section> = { "/admin": "inicio", "/alunos": "alunos", "/livros": "livros", "/emprestimos": "emprestimos", "/analytics": "analytics", "/importar": "importar", "/usuarios": "usuarios" };
    if (routeSections[pathname]) setSection(routeSections[pathname]);
  }, [pathname]);

  useEffect(() => {
    if (authReady && pathname !== "/login" && !token) router.replace("/");
  }, [authReady, pathname, router, token]);

  const request = useCallback(async (path: string, options: RequestInit = {}, authToken = token) => {
    const method = options.method || "GET";
    try {
      const response = await fetch(`/api/ello${path}`, {
        ...options,
        headers: {
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          ...options.headers,
        },
      });
      const text = await response.text();
      const body = text ? JSON.parse(text) : null;
      if (!response.ok) throw new Error(prettyError(body));
      return body;
    } catch (error) {
      if (error instanceof SyntaxError) throw new Error("A API retornou uma resposta inválida.");
      if (error instanceof TypeError) throw new Error("Não foi possível alcançar a API. Confira a URL e o CORS.");
      throw error;
    }
  }, [apiUrl, token]);

  const checkApi = useCallback(async () => {
    setAlive("checking");
    try { await request("/alive", {}, ""); setAlive("online"); }
    catch { setAlive("offline"); }
  }, [request]);

  const loadMe = useCallback(async (currentToken = token) => {
    if (!currentToken) return;
    try {
      const user = await request("/auth/me", {}, currentToken);
      if (!user.cargos?.some((cargo: string) => ["biblioteca", "admin", "dev"].includes(cargo))) throw new Error("Esta conta não tem permissão para acessar a gestão.");
      setMe(user);
    }
    catch (error) { setToken(""); setMe(null); setNotice((error as Error).message || "Não foi possível entrar."); }
  }, [request, token]);

  useEffect(() => { checkApi(); }, [apiUrl]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (token) loadMe(token); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submitLogin(event: FormEvent) {
    event.preventDefault(); setBusy(true); setNotice("");
    try {
      const data = await request("/auth/login", { method: "POST", body: JSON.stringify({ login, senha: password }) }, "");
      sessionStorage.setItem("ello-token", data.access_token); setToken(data.access_token); router.push("/admin");
      setPassword(""); setNotice("Sessão iniciada.");
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  function logout() { sessionStorage.removeItem("ello-token"); setToken(""); setMe(null); setSection("inicio"); router.replace("/login"); }

  const loadStudents = useCallback(async () => { try { setStudents(await request("/alunos")); } catch (e) { setNotice((e as Error).message); } }, [request]);
  const loadBooks = useCallback(async () => { try { setBooks(await request("/livros")); } catch (e) { setNotice((e as Error).message); } }, [request]);
  const loadUsers = useCallback(async () => { try { setUsers(await request("/usuarios")); } catch (e) { setNotice((e as Error).message); } }, [request]);
  const loadLoans = useCallback(async () => { try { setLoans(await request("/emprestimos")); } catch (e) { setNotice((e as Error).message); } }, [request]);
  const loadAnalytics = useCallback(async (query = "") => { try { setAnalytics(await request(`/analytics/biblioteca${query}`)); } catch (e) { setNotice((e as Error).message); } }, [request]);

  useEffect(() => {
    if (!me) return;
    if (section === "alunos") loadStudents();
    if (section === "livros") loadBooks();
    if (section === "emprestimos") { loadStudents(); loadBooks(); loadLoans(); }
    if (section === "analytics") loadAnalytics();
    if (section === "usuarios" && me.cargos.some((cargo) => ["admin", "dev"].includes(cargo))) loadUsers();
  }, [section, me]); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveStudent(event: FormEvent) {
    event.preventDefault(); setBusy(true);
    try {
      const path = editingStudent ? `/alunos/${editingStudent}` : "/alunos";
      await request(path, { method: editingStudent ? "PUT" : "POST", body: JSON.stringify(studentForm) });
      setStudentForm(emptyStudent); setEditingStudent(null); await loadStudents(); setNotice("Aluno salvo.");
    } catch (e) { setNotice((e as Error).message); } finally { setBusy(false); }
  }

  async function editStudent(id: number) {
    try { const item = await request(`/alunos/${id}`); setStudentForm(item); setEditingStudent(id); window.scrollTo({ top: 0, behavior: "smooth" }); }
    catch (e) { setNotice((e as Error).message); }
  }

  async function deleteStudent(id: number) {
    if (!confirm("Excluir este aluno?")) return;
    try { await request(`/alunos/${id}`, { method: "DELETE" }); await loadStudents(); setNotice("Aluno excluído."); }
    catch (e) { setNotice((e as Error).message); }
  }

  async function saveBook(event: FormEvent) {
    event.preventDefault(); setBusy(true);
    const payload = { ...bookForm, numero_paginas: bookForm.numero_paginas ? Number(bookForm.numero_paginas) : null };
    try {
      const path = editingBook ? `/livros/${editingBook}` : "/livros";
      await request(path, { method: editingBook ? "PUT" : "POST", body: JSON.stringify(editingBook ? { ...payload, confirmar_duplicado: undefined } : payload) });
      setBookForm(emptyBook); setEditingBook(null); await loadBooks(); setNotice("Livro salvo.");
    } catch (e) {
      const message = (e as Error).message;
      if (!editingBook && message.includes("Confirme") && confirm(`${message}\n\nAdicionar uma unidade ao estoque?`)) {
        setBookForm((old) => ({ ...old, confirmar_duplicado: true }));
      }
      setNotice(message);
    } finally { setBusy(false); }
  }

  async function editBook(id: number) {
    try {
      const item = await request(`/livros/${id}`);
      setBookForm({ ...emptyBook, ...item, numero_paginas: item.numero_paginas?.toString() || "" }); setEditingBook(id); window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) { setNotice((e as Error).message); }
  }

  async function deleteBook(id: number, all = false) {
    if (!confirm(all ? "Excluir o cadastro e todas as unidades?" : "Remover uma unidade do estoque?")) return;
    try { await request(`/livros/${id}${all ? "?remover_todos=true" : ""}`, { method: "DELETE" }); await loadBooks(); setNotice("Estoque atualizado."); }
    catch (e) { setNotice((e as Error).message); }
  }

  async function importCsv() {
    setBusy(true);
    try { const result = await request("/livros/importar-csv", { method: "POST", body: JSON.stringify({ conteudo: csv }) }); setNotice(`Importação concluída: ${result.livros_novos} livros novos adicionados.`); }
    catch (e) { setNotice((e as Error).message); } finally { setBusy(false); }
  }

  async function createUser(event: FormEvent) {
    event.preventDefault(); setBusy(true);
    try { await request("/usuarios", { method: "POST", body: JSON.stringify(userForm) }); setUserForm(emptyUser); await loadUsers(); setNotice("Usuário criado."); }
    catch (e) { setNotice((e as Error).message); } finally { setBusy(false); }
  }

  async function saveLoan(event: FormEvent) {
    event.preventDefault(); setBusy(true); setNotice("");
    try {
      const alunoId = loanForm.novo_aluno
        ? (await request("/alunos", { method: "POST", body: JSON.stringify({ matricula: loanForm.matricula, nome: loanForm.nome, turma: loanForm.turma, telefone: loanForm.telefone }) })).id
        : Number(loanForm.aluno_id);
      await request("/emprestimos", { method: "POST", body: JSON.stringify({ aluno_id: alunoId, livro_id: Number(loanForm.livro_id), data_prevista: loanForm.data_prevista }) });
      setLoanForm(emptyLoan); await Promise.all([loadLoans(), loadBooks()]); setNotice("Empréstimo registrado. O estoque do livro foi atualizado.");
    } catch (e) { setNotice((e as Error).message); } finally { setBusy(false); }
  }

  async function returnLoan(loan: Loan) {
    if (!confirm(`Confirmar devolução de "${loan.livro.titulo}"?`)) return;
    setBusy(true);
    try {
      await request(`/emprestimos/${loan.id}/devolver`, { method: "POST", body: JSON.stringify({}) });
      await Promise.all([loadLoans(), loadBooks()]); setNotice("Devolução registrada. O estoque foi atualizado.");
    } catch (e) { setNotice((e as Error).message); } finally { setBusy(false); }
  }

  async function setUserRoles(user: User) {
    const current = user.cargos.join(", "); const value = prompt("Cargos separados por vírgula:", current); if (value === null) return;
    try { await request(`/usuarios/${user.id}/cargos`, { method: "PUT", body: JSON.stringify({ cargos: value.split(",").map((x) => x.trim()).filter(Boolean) }) }); await loadUsers(); }
    catch (e) { setNotice((e as Error).message); }
  }

  async function resetPassword(user: User) {
    const value = prompt(`Nova senha para ${user.nome} (mínimo 8 caracteres):`); if (!value) return;
    try { await request(`/usuarios/${user.id}/senha`, { method: "PUT", body: JSON.stringify({ senha: value }) }); setNotice("Senha redefinida."); }
    catch (e) { setNotice((e as Error).message); }
  }

  async function toggleUser(user: User) {
    try { await request(`/usuarios/${user.id}/ativo`, { method: "PUT", body: JSON.stringify({ ativo: !user.ativo }) }); await loadUsers(); }
    catch (e) { setNotice((e as Error).message); }
  }

  async function deleteUser(user: User) {
    if (user.id === me?.id) { setNotice("Você não pode excluir a própria conta."); return; }
    if (!confirm(`Excluir permanentemente o usuário ${user.nome}?`)) return;
    try { await request(`/usuarios/${user.id}`, { method: "DELETE" }); await loadUsers(); setNotice("Usuário excluído."); }
    catch (e) { setNotice((e as Error).message); }
  }

  async function clearData(scope: "livros" | "alunos" | "usuarios" | "tudo", phrase: string) {
    const typed = prompt(`Ação irreversível. Digite exatamente: ${phrase}`);
    if (typed === null) return;
    if (typed !== phrase) { setNotice("Frase incorreta. Nada foi apagado."); return; }
    try {
      const result = await request("/dev/limpar", { method: "POST", body: JSON.stringify({ escopo: scope, confirmacao: typed }) });
      setNotice(`Limpeza concluída: ${JSON.stringify(result.removidos)}.`);
      if (scope === "livros" || scope === "tudo") setBooks([]);
      if (scope === "alunos" || scope === "tudo") setStudents([]);
      if (scope === "usuarios" || scope === "tudo") await loadUsers();
    } catch (e) { setNotice((e as Error).message); }
  }

  const filteredStudents = useMemo(() => students.filter((x) => `${x.nome} ${x.matricula} ${x.turma}`.toLowerCase().includes(studentSearch.toLowerCase())), [students, studentSearch]);
  const filteredBooks = useMemo(() => books.filter((x) => `${x.titulo} ${x.autor || ""} ${x.cdu}`.toLowerCase().includes(bookSearch.toLowerCase())), [books, bookSearch]);
  const pages = Math.max(1, Math.ceil(filteredBooks.length / pageSize));
  const visibleBooks = filteredBooks.slice((page - 1) * pageSize, page * pageSize);
  useEffect(() => { setPage(1); }, [bookSearch, pageSize]);

  if (!me && pathname === "/login") return (
    <main className="login-shell">
      <h1 className="simple-login-title">Login</h1>
      <section className="login-intro"><span className="eyebrow">Ello · painel de integração</span><h1>A API inteira,<br /><em>sem abrir o Swagger.</em></h1><p>Um painel local para validar autenticação, biblioteca, alunos e usuários na API publicada.</p><div className={`api-state ${alive}`}><i /> API {alive === "online" ? "online" : alive === "offline" ? "indisponível" : "verificando"}</div></section>
      <form className="login-card" onSubmit={submitLogin}><div><span className="step">01</span><h2>Entrar na gestão</h2><p>Use uma conta criada pelo administrador.</p></div><label>Endereço da API<input value={apiUrl} readOnly /></label><label>Login<input autoFocus value={login} onChange={(e) => setLogin(e.target.value)} /></label><label>Senha<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>{notice && <p className="form-error">{notice}</p>}<button className="primary" disabled={busy}>{busy ? "Conectando…" : "Entrar"}</button><button type="button" className="text-button" onClick={checkApi}>Testar conexão sem login</button></form>
    </main>
  );
  if (!me) return null;

  const isDev = me.cargos.includes("dev");
  const admin = me.cargos.some((cargo) => ["admin", "dev"].includes(cargo));
  return (
    <main className="app-shell">
      <aside className="sidebar"><div className="brand"><b>E</b><div>ProjetoEllo<small>Escola Djalma Marinho</small></div></div><nav>{(["inicio", "alunos", "livros", "emprestimos", "analytics", "importar"] as Section[]).map((item, index) => <button key={item} className={section === item ? "active" : ""} onClick={() => { setSection(item); router.push(({ inicio: "/admin", alunos: "/alunos", livros: "/livros", emprestimos: "/emprestimos", analytics: "/analytics", importar: "/importar" } as Record<string, string>)[item]); }}><span>0{index + 1}</span>{item === "analytics" ? "indicadores" : item}</button>)}{admin && <button className={section === "usuarios" ? "active" : ""} onClick={() => { setSection("usuarios"); router.push("/usuarios"); }}><span>07</span>usuários</button>}{isDev && <button className={section === "limpeza" ? "active" : ""} onClick={() => setSection("limpeza")}><span>08</span>limpeza</button>}</nav><div className="account"><div className="avatar">{me.nome.slice(0, 2).toUpperCase()}</div><div><b>{me.nome}</b><small>{me.cargos.join(" · ") || "sem cargo"}</small></div><button onClick={logout} title="Sair">↗</button></div></aside>
      <section className="workspace"><header><div><span className="eyebrow">{section} / produção</span><h1>{section === "inicio" ? "Central de operação" : section[0].toUpperCase() + section.slice(1)}</h1></div><div className="header-actions"><span className={`api-state ${alive}`}><i />{alive}</span></div></header>{notice && <div className="notice" onClick={() => setNotice("")}>{notice}<span>×</span></div>}
        {section === "inicio" && <Overview me={me} students={students} books={books} request={request} setSection={setSection} />}
        {section === "alunos" && <><PanelTitle title={editingStudent ? `Editando aluno #${editingStudent}` : "Novo aluno"} note="Matrícula é única na escola." /><form className="inline-form student-form" onSubmit={saveStudent}>{Object.keys(emptyStudent).map((key) => <label key={key}>{key}<input required value={studentForm[key as keyof typeof studentForm]} onChange={(e) => setStudentForm({ ...studentForm, [key]: e.target.value })} /></label>)}<button className="primary" disabled={busy}>{editingStudent ? "Atualizar" : "Cadastrar"}</button>{editingStudent && <button type="button" className="outline" onClick={() => { setEditingStudent(null); setStudentForm(emptyStudent); }}>Cancelar</button>}</form><DataToolbar value={studentSearch} setValue={setStudentSearch} count={filteredStudents.length} reload={loadStudents} /><div className="table-wrap"><table><thead><tr><th>ID</th><th>Matrícula</th><th>Nome</th><th>Turma</th><th>Telefone</th><th /></tr></thead><tbody>{filteredStudents.map((x) => <tr key={x.id}><td>#{x.id}</td><td className="mono">{x.matricula}</td><td><b>{x.nome}</b></td><td>{x.turma}</td><td>{x.telefone}</td><td className="row-actions"><button onClick={() => editStudent(x.id)}>editar</button><button className="danger" onClick={() => deleteStudent(x.id)}>excluir aluno</button></td></tr>)}</tbody></table></div></>}
        {section === "livros" && <><PanelTitle title={editingBook ? `Editando livro #${editingBook}` : "Novo livro"} note="Duplicatas podem incrementar o estoque após confirmação." /><form className="inline-form book-form" onSubmit={saveBook}>{Object.entries(emptyBook).filter(([k]) => k !== "confirmar_duplicado").map(([key]) => <label key={key}>{key.replaceAll("_", " ")}<input required={["cdu", "titulo"].includes(key)} type={key === "numero_paginas" ? "number" : "text"} value={String(bookForm[key as keyof typeof bookForm] ?? "")} onChange={(e) => setBookForm({ ...bookForm, [key]: e.target.value })} /></label>)}<label className="check"><input type="checkbox" checked={bookForm.confirmar_duplicado} onChange={(e) => setBookForm({ ...bookForm, confirmar_duplicado: e.target.checked })} />Confirmar unidade duplicada</label><button className="primary" disabled={busy}>{editingBook ? "Atualizar" : "Cadastrar"}</button>{editingBook && <button type="button" className="outline" onClick={() => { setEditingBook(null); setBookForm(emptyBook); }}>Cancelar</button>}</form><div className="data-toolbar"><label>Buscar<input placeholder="título, autor ou CDU" value={bookSearch} onChange={(e) => setBookSearch(e.target.value)} /></label><label>Por página<select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>{[10,25,50,100].map(n => <option key={n}>{n}</option>)}</select></label><span>{filteredBooks.length} registros</span><button className="outline" onClick={loadBooks}>Atualizar</button></div><div className="table-wrap"><table><thead><tr><th>ID</th><th>CDU</th><th>Título</th><th>Autor</th><th>Ano</th><th>Estoque</th><th /></tr></thead><tbody>{visibleBooks.map((x) => <tr key={x.id}><td>#{x.id}</td><td className="mono">{x.cdu}</td><td><b>{x.titulo}</b><small>{x.editora || "Editora não informada"}</small></td><td>{x.autor || "—"}</td><td>{x.data_publicacao || "—"}</td><td><span className="stock">{x.estoque}</span></td><td className="row-actions"><button onClick={() => editBook(x.id)}>editar</button><button onClick={() => deleteBook(x.id)}>remover 1 unidade</button><button className="danger" onClick={() => deleteBook(x.id, true)}>excluir tudo</button></td></tr>)}</tbody></table></div><div className="pagination"><button disabled={page === 1} onClick={() => setPage(page - 1)}>← anterior</button><span>{page} / {pages}</span><button disabled={page === pages} onClick={() => setPage(page + 1)}>próxima →</button></div></>}
        {section === "importar" && <><PanelTitle title="Importar catálogo CSV" note="Formato separado por ponto e vírgula, com oito colunas." /><div className="import-grid"><section><label className="file-drop">Selecionar arquivo CSV<input type="file" accept=".csv,text/csv" onChange={(e) => { const file = e.target.files?.[0]; if (file) file.text().then(setCsv); }} /><span>ou cole o conteúdo abaixo</span></label><textarea value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="CDU;Título;Autor;Editora;Data;Edição;Coleção;Páginas" /><button className="primary" disabled={!csv || busy} onClick={importCsv}>Importar para a API</button></section><aside><b>Antes de enviar</b><ol><li>Confira se há oito colunas.</li><li>O cabeçalho é ignorado automaticamente.</li><li>Livros equivalentes somam estoque.</li></ol></aside></div></>}
        {section === "usuarios" && admin && <><PanelTitle title="Novo usuário da gestão" note="Alunos não possuem login." /><form className="inline-form user-form" onSubmit={createUser}><label>nome<input required value={userForm.nome} onChange={(e) => setUserForm({ ...userForm, nome: e.target.value })} /></label><label>login<input required value={userForm.login} onChange={(e) => setUserForm({ ...userForm, login: e.target.value })} /></label><label>senha inicial<input required minLength={8} type="password" value={userForm.senha} onChange={(e) => setUserForm({ ...userForm, senha: e.target.value })} /></label><label>cargo<select value={userForm.cargos[0]} onChange={(e) => setUserForm({ ...userForm, cargos: [e.target.value] })}><option>biblioteca</option><option>admin</option>{isDev && <option>dev</option>}</select></label><button className="primary" disabled={busy}>Criar usuário</button></form><DataToolbar value="" setValue={() => {}} count={users.length} reload={loadUsers} hideSearch /><div className="table-wrap"><table><thead><tr><th>ID</th><th>Nome</th><th>Login</th><th>Cargos</th><th>Status</th><th /></tr></thead><tbody>{users.map((x) => <tr key={x.id}><td>#{x.id}</td><td><b>{x.nome}</b></td><td className="mono">{x.login}</td><td>{x.cargos.join(", ") || "sem cargo"}</td><td><span className={`status-pill ${x.ativo ? "on" : "off"}`}>{x.ativo ? "ativo" : "inativo"}</span></td><td className="row-actions"><button onClick={() => setUserRoles(x)}>cargos</button><button onClick={() => resetPassword(x)}>senha</button><button className={x.ativo ? "danger" : ""} onClick={() => toggleUser(x)}>{x.ativo ? "desativar" : "ativar"}</button><button disabled={x.id === me.id} className="danger" onClick={() => deleteUser(x)}>{x.id === me.id ? "sua conta" : "excluir usuário"}</button></td></tr>)}</tbody></table></div></>}
        {section === "limpeza" && isDev && <><PanelTitle title="Limpeza do banco" note="Zona exclusiva para desenvolvedores. Todas as ações são irreversíveis." /><div className="danger-grid"><button onClick={() => clearData("livros", "ZERAR LIVROS")}><b>Zerar livros</b><span>Apaga todo o catálogo e estoque.</span></button><button onClick={() => clearData("alunos", "ZERAR ALUNOS")}><b>Zerar alunos</b><span>Apaga todas as matrículas cadastradas.</span></button><button onClick={() => clearData("usuarios", "ZERAR CONTAS")}><b>Zerar contas</b><span>Apaga contas admin e biblioteca. Devs ficam.</span></button><button className="nuclear" onClick={() => clearData("tudo", "ZERAR TUDO")}><b>Zerar tudo</b><span>Apaga livros, alunos e contas comuns. Devs ficam.</span></button></div></>}
        {section === "emprestimos" && <LoansPanel loans={loans} students={students} books={books} loanForm={loanForm} setLoanForm={setLoanForm} busy={busy} saveLoan={saveLoan} returnLoan={returnLoan} reload={loadLoans} />}
        {section === "analytics" && <AnalyticsPanel analytics={analytics} reload={loadAnalytics} />}
      </section>
    </main>
  );
}

function LoansPanel({ loans, students, books, loanForm, setLoanForm, busy, saveLoan, returnLoan, reload }: { loans: Loan[]; students: Student[]; books: Book[]; loanForm: typeof emptyLoan; setLoanForm: (form: typeof emptyLoan) => void; busy: boolean; saveLoan: (event: FormEvent) => void; returnLoan: (loan: Loan) => void; reload: () => void }) {
  const openLoans = loans.filter((loan) => loan.status !== "devolvido");
  const overdueLoans = loans.filter((loan) => loan.status === "atrasado");
  const selectedStudent = students.find((student) => student.id === Number(loanForm.aluno_id));
  const availableBooks = books.filter((book) => book.estoque > 0);
  const [studentSearch, setStudentSearch] = useState("");
  const [bookSearch, setBookSearch] = useState("");
  const filteredStudents = students.filter((student) => `${student.nome} ${student.matricula}`.toLowerCase().includes(studentSearch.toLowerCase()));
  const filteredBooks = availableBooks.filter((book) => `${book.titulo} ${book.autor || ""}`.toLowerCase().includes(bookSearch.toLowerCase()));

  return <><PanelTitle title="Registrar empréstimo" note="O contato do aluno é puxado do cadastro; livros sem estoque não podem ser emprestados." />
    <div className="loan-summary"><div><span>em aberto</span><strong>{openLoans.length}</strong></div><div className={overdueLoans.length ? "overdue" : ""}><span>atrasados</span><strong>{overdueLoans.length}</strong></div><div><span>devolvidos</span><strong>{loans.length - openLoans.length}</strong></div></div>
    {overdueLoans.length > 0 && <div className="loan-alert"><b>Atenção: {overdueLoans.length} empréstimo{overdueLoans.length > 1 ? "s" : ""} em atraso.</b><span>Confira os prazos abaixo e entre em contato com os alunos.</span></div>}
    <form className="inline-form loan-form" onSubmit={saveLoan}>
      <label className="check loan-new-student"><input type="checkbox" checked={loanForm.novo_aluno} onChange={(e) => setLoanForm({ ...loanForm, novo_aluno: e.target.checked, aluno_id: "" })} />Aluno ainda não cadastrado</label>
      {loanForm.novo_aluno ? <><label>Nome do aluno<input required value={loanForm.nome} onChange={(e) => setLoanForm({ ...loanForm, nome: e.target.value })} /></label><label>Matrícula<input required value={loanForm.matricula} onChange={(e) => setLoanForm({ ...loanForm, matricula: e.target.value })} /></label><label>Turma<input required value={loanForm.turma} onChange={(e) => setLoanForm({ ...loanForm, turma: e.target.value })} /></label><label>Contato<input required value={loanForm.telefone} onChange={(e) => setLoanForm({ ...loanForm, telefone: e.target.value })} /></label></> : <><label>Buscar aluno<input value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} placeholder="Digite o nome" /></label><label>Aluno<select required value={loanForm.aluno_id} onChange={(e) => setLoanForm({ ...loanForm, aluno_id: e.target.value })}><option value="">Selecione o aluno</option>{filteredStudents.map((student) => <option key={student.id} value={student.id}>{student.nome} · {student.matricula}</option>)}</select></label><label>Contato<input value={selectedStudent?.telefone || ""} placeholder="Selecione um aluno" readOnly /></label></>}
      <label>Buscar livro<input value={bookSearch} onChange={(e) => setBookSearch(e.target.value)} placeholder="Digite o nome" /></label><label>Livro<select required value={loanForm.livro_id} onChange={(e) => setLoanForm({ ...loanForm, livro_id: e.target.value })}><option value="">Selecione o livro</option>{filteredBooks.map((book) => <option key={book.id} value={book.id}>{book.titulo} ({book.estoque} disponível{book.estoque === 1 ? "" : "is"})</option>)}</select></label>
      <label>Data prevista<input required type="date" value={loanForm.data_prevista} onChange={(e) => setLoanForm({ ...loanForm, data_prevista: e.target.value })} /></label><button className="primary" disabled={busy || !availableBooks.length}>{busy ? "Registrando…" : "Registrar empréstimo"}</button>
    </form>
    <div className="data-toolbar"><span>{openLoans.length} pendências · {loans.length} no histórico</span><button className="outline" onClick={reload}>Atualizar</button></div>
    <div className="table-wrap"><table><thead><tr><th>Aluno / contato</th><th>Livro</th><th>Empréstimo</th><th>Prevista</th><th>Status</th><th /></tr></thead><tbody>{loans.map((loan) => <tr key={loan.id} className={loan.status === "atrasado" ? "loan-overdue" : ""}><td><b>{loan.aluno.nome}</b><small>{loan.aluno.telefone || "Sem telefone"}</small></td><td><b>{loan.livro.titulo}</b><small>{loan.livro.autor || "Autor não informado"}</small></td><td>{formatDate(loan.data_emprestimo)}</td><td>{formatDate(loan.data_prevista)}</td><td><span className={`status-pill ${loan.status === "atrasado" ? "off" : "on"}`}>{loan.status}</span></td><td className="row-actions">{loan.status !== "devolvido" && <button onClick={() => returnLoan(loan)}>registrar devolução</button>}{loan.status === "atrasado" && loan.aluno.telefone && <a className="whatsapp-link" href={whatsappLink(loan)} target="_blank" rel="noreferrer">WhatsApp</a>}</td></tr>)}{!loans.length && <tr><td colSpan={6} className="empty-table">Nenhum empréstimo registrado.</td></tr>}</tbody></table></div>
  </>;
}

function formatDate(value: string) { return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR"); }
function whatsappLink(loan: Loan) {
  let phone = loan.aluno.telefone.replace(/\D/g, "");
  if (phone.startsWith("0")) phone = phone.slice(1);
  if (!phone.startsWith("55")) phone = `55${phone}`;
  const message = `Olá! Aqui é da biblioteca da escola. O livro "${loan.livro.titulo}", emprestado para ${loan.aluno.nome}, tinha devolução prevista para ${formatDate(loan.data_prevista)} e ainda não foi devolvido.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

function AnalyticsPanel({ analytics, reload }: { analytics: LibraryAnalytics | null; reload: (query?: string) => void }) {
  const [start, setStart] = useState(""); const [end, setEnd] = useState(""); const [limit, setLimit] = useState("10");
  function apply() { const params = new URLSearchParams(); if (start) params.set("data_inicio", start); if (end) params.set("data_fim", end); params.set("limite", limit); reload(`?${params}`); }
  const summary = analytics?.resumo;
  return <><PanelTitle title="Indicadores da biblioteca" note="Rankings e totais consideram a data em que o empréstimo foi registrado." />
    <form className="analytics-filter" onSubmit={(event) => { event.preventDefault(); apply(); }}><label>Início<input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label><label>Fim<input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label><label>Itens por ranking<input type="number" min="1" max="100" value={limit} onChange={(e) => setLimit(e.target.value)} /></label><button className="primary">Aplicar filtros</button></form>
    {summary && <><div className="loan-summary analytics-summary"><div><span>empréstimos</span><strong>{summary.emprestimos}</strong></div><div><span>ativos</span><strong>{summary.ativos}</strong></div><div><span>devolvidos</span><strong>{summary.devolvidos}</strong></div><div className={summary.atrasados ? "overdue" : ""}><span>atrasados</span><strong>{summary.atrasados}</strong></div></div><div className="rankings"><Ranking title="Turmas que mais leram" items={analytics.turmas.map((item) => [item.turma, item.quantidade])} /><Ranking title="Alunos com mais empréstimos" items={analytics.alunos.map((item) => [`${item.nome} · ${item.turma}`, item.quantidade])} /><Ranking title="Livros mais emprestados" items={analytics.livros.map((item) => [`${item.titulo}${item.autor ? ` · ${item.autor}` : ""}`, item.quantidade])} /></div></>}
  </>;
}
function Ranking({ title, items }: { title: string; items: [string, number][] }) { return <section className="ranking"><h3>{title}</h3>{items.length ? <ol>{items.map(([name, count], index) => <li key={`${name}-${index}`}><span>{name}</span><b>{count}</b></li>)}</ol> : <p>Sem dados para este período.</p>}</section>; }

function PanelTitle({ title, note }: { title: string; note: string }) { return <div className="panel-title"><h2>{title}</h2><p>{note}</p></div>; }
function DataToolbar({ value, setValue, count, reload, hideSearch = false }: { value: string; setValue: (x: string) => void; count: number; reload: () => void; hideSearch?: boolean }) { return <div className="data-toolbar">{!hideSearch && <label>Buscar<input value={value} onChange={(e) => setValue(e.target.value)} placeholder="digite para filtrar" /></label>}<span>{count} registros</span><button className="outline" onClick={reload}>Atualizar</button></div>; }
function Overview({ me, students, books, request, setSection }: { me: User; students: Student[]; books: Book[]; request: (path: string, options?: RequestInit) => Promise<any>; setSection: (s: Section) => void }) {
  const [stats, setStats] = useState({ students: students.length, books: books.length, stock: books.reduce((a, b) => a + b.estoque, 0) });
  useEffect(() => { Promise.all([request("/alunos"), request("/livros")]).then(([s, b]) => setStats({ students: s.length, books: b.length, stock: b.reduce((a: number, x: Book) => a + x.estoque, 0) })).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="overview"><section className="welcome"><span>sessão autenticada</span><h2>Olá, {me.nome.split(" ")[0]}.</h2><p>Use as opções ao lado para organizar alunos, livros e empréstimos.</p></section><div className="numbers"><button onClick={() => setSection("alunos")}><span>alunos</span><strong>{stats.students}</strong><small>cadastros</small></button><button onClick={() => setSection("livros")}><span>catálogo</span><strong>{stats.books}</strong><small>títulos</small></button><button onClick={() => setSection("livros")}><span>acervo</span><strong>{stats.stock}</strong><small>unidades</small></button></div></div>;
}
