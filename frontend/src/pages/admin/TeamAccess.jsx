import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Plus, ShieldCheck, Trash2, UserCheck, UserX, Users, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';

const TeamAccess = () => {
  const [users, setUsers] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [loading, setLoading] = useState(true);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('ADMIN');
  const [showCreatePass, setShowCreatePass] = useState(false);
  const [savingCreate, setSavingCreate] = useState(false);

  const [passwordTarget, setPasswordTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [savingPass, setSavingPass] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const [usersRes, meRes] = await Promise.all([api.get('/admin/users'), api.get('/auth/me')]);
      setUsers(Array.isArray(usersRes.data) ? usersRes.data : []);
      setCurrentUserId(meRes.data?.id || null);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao carregar lista de acessos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || password.length < 6) {
      toast.error('Preencha nome, e-mail e senha com pelo menos 6 caracteres.');
      return;
    }
    setSavingCreate(true);
    try {
      await api.post('/admin/users', {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
      });
      toast.success('Novo acesso criado com sucesso.');
      setName('');
      setEmail('');
      setPassword('');
      setRole('ADMIN');
      setIsCreateOpen(false);
      await fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Nao foi possivel criar o acesso.');
    } finally {
      setSavingCreate(false);
    }
  };

  const handleToggleActive = async (user) => {
    try {
      await api.patch(`/admin/users/${user.id}`, { is_active: !user.is_active });
      toast.success(user.is_active ? 'Acesso desativado.' : 'Acesso reativado.');
      await fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Nao foi possivel atualizar o status.');
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (!passwordTarget || newPassword.length < 6) {
      toast.error('A nova senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    setSavingPass(true);
    try {
      await api.patch(`/admin/users/${passwordTarget.id}`, { password: newPassword });
      toast.success(`Senha de ${passwordTarget.email} atualizada.`);
      setPasswordTarget(null);
      setNewPassword('');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao atualizar senha.');
    } finally {
      setSavingPass(false);
    }
  };

  const handleDeleteUser = async (user) => {
    if (!window.confirm(`Excluir permanentemente o acesso ${user.email}?`)) return;
    try {
      await api.delete(`/admin/users/${user.id}`);
      toast.success('Acesso removido.');
      await fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Nao foi possivel remover o acesso.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-neon/10 border border-cyan-neon/25 flex items-center justify-center text-cyan-neon shrink-0">
              <Users size={20} />
            </div>
            <div>
              <h2 className="text-2xl md:text-3xl font-black text-white uppercase tracking-tight font-display">
                Equipe & Acessos
              </h2>
              <p className="text-neutral-400 text-sm">
                Crie novos e-mails de login, altere senhas ou desative acessos antigos do painel.
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-neon text-eerie-black font-black text-xs uppercase tracking-wider hover:opacity-90 active:scale-95 transition-all shrink-0"
        >
          <Plus size={16} />
          Novo Acesso
        </button>
      </div>

      {loading ? (
        <div className="bg-eerie-black border border-white/10 rounded-2xl p-8 text-center text-neutral-400 text-sm">
          Carregando acessos...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {users.map((user) => {
            const isSelf = currentUserId === user.id;
            return (
              <div
                key={user.id}
                className="bg-eerie-black border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-white/20 transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base font-bold text-white truncate">{user.name}</span>
                    {isSelf && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-cyan-neon/15 text-cyan-neon border border-cyan-neon/30">
                        Você
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-white/5 text-neutral-300 border border-white/10 inline-flex items-center gap-1">
                      <ShieldCheck size={11} className="text-purple-electric" />
                      {user.role}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                        user.is_active
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-red-500/10 text-red-400 border-red-500/30'
                      }`}
                    >
                      {user.is_active ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                  <p className="text-sm text-neutral-400 font-mono truncate">{user.email}</p>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <button
                    onClick={() => {
                      setPasswordTarget(user);
                      setNewPassword('');
                      setShowNewPass(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-white/5 hover:bg-white/10 text-white border border-white/10 transition-colors"
                  >
                    <KeyRound size={14} className="text-cyan-neon" />
                    Alterar Senha
                  </button>

                  {!isSelf && (
                    <>
                      <button
                        onClick={() => handleToggleActive(user)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ${
                          user.is_active
                            ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
                            : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {user.is_active ? <UserX size={14} /> : <UserCheck size={14} />}
                        {user.is_active ? 'Desativar' : 'Ativar'}
                      </button>

                      <button
                        onClick={() => handleDeleteUser(user)}
                        className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 transition-colors"
                        title="Excluir acesso"
                        aria-label="Excluir acesso"
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setIsCreateOpen(false)} />
          <div className="relative bg-eerie-black border border-white/15 rounded-2xl w-full max-w-md p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white uppercase tracking-tight">Novo Acesso ao Painel</h3>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1.5">
                  Nome (Ex.: Jonathan, Sergio, Caixa)
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nome do responsável"
                  className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1.5">
                  E-mail de Login
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="exemplo@vaipershoprio.com.br"
                  className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1.5">
                  Senha (mínimo 6 caracteres)
                </label>
                <div className="relative">
                  <input
                    type={showCreatePass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Crie uma senha forte"
                    className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 pr-10 text-sm text-white focus:outline-none focus:border-cyan-neon"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white"
                    aria-label="Mostrar ou ocultar senha"
                  >
                    {showCreatePass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1.5">
                  Tipo de Perfil
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon"
                >
                  <option value="ADMIN">ADMIN (Acesso total)</option>
                  <option value="OPERADOR">OPERADOR (Equipe / Loja)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider text-neutral-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCreate}
                  className="px-5 py-2.5 rounded-xl bg-cyan-neon text-eerie-black font-black text-xs uppercase tracking-wider hover:opacity-90 disabled:opacity-50"
                >
                  {savingCreate ? 'Salvando...' : 'Criar Acesso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {passwordTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setPasswordTarget(null)} />
          <div className="relative bg-eerie-black border border-white/15 rounded-2xl w-full max-w-md p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white uppercase tracking-tight">Alterar Senha</h3>
              <button
                onClick={() => setPasswordTarget(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-sm text-neutral-400">
              Definindo nova senha para <span className="text-white font-mono">{passwordTarget.email}</span>
            </p>

            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div className="relative">
                <input
                  type={showNewPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nova senha (mínimo 6 caracteres)"
                  className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 pr-10 text-sm text-white focus:outline-none focus:border-cyan-neon"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white"
                  aria-label="Mostrar ou ocultar senha"
                >
                  {showNewPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPasswordTarget(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider text-neutral-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPass}
                  className="px-5 py-2.5 rounded-xl bg-cyan-neon text-eerie-black font-black text-xs uppercase tracking-wider hover:opacity-90 disabled:opacity-50"
                >
                  {savingPass ? 'Atualizando...' : 'Salvar Senha'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamAccess;
