import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Copy,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { ApiError, contactsApi } from '@/lib/api';
import type { Contact, ContactRole, Workspace } from '@/types/api';

const ROLE_LABELS: Record<ContactRole, string> = {
  CLIENT: 'Cliente',
  SUPPLIER: 'Fornecedor',
  FREELANCER: 'Freelancer',
};

const ROLE_BADGE_VARIANTS: Record<
  ContactRole,
  'income' | 'warning' | 'forecast'
> = {
  CLIENT: 'income',
  SUPPLIER: 'warning',
  FREELANCER: 'forecast',
};

interface ContactWithWorkspace extends Contact {
  workspace: Workspace;
}

export function ContactsPage() {
  const queryClient = useQueryClient();
  const { scope, activeWorkspace, targetWorkspaces, isConsolidated } =
    useWorkspace();

  const [roleFilter, setRoleFilter] = useState<ContactRole | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ContactWithWorkspace | null>(null);
  const [selectedWsId, setSelectedWsId] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<ContactRole>('CLIENT');
  const [document, setDocument] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [pixKey, setPixKey] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const wsIds = targetWorkspaces.map((w) => w.id);

  const contactsQuery = useQuery({
    queryKey: ['contacts', scope, wsIds, roleFilter, search],
    enabled: wsIds.length > 0,
    queryFn: async () => {
      const results = await Promise.all(
        targetWorkspaces.map(async (ws) => {
          const items = await contactsApi.list(ws.id, {
            role: roleFilter === 'ALL' ? undefined : roleFilter,
            search: search || undefined,
          });
          return items.map((item) => ({ ...item, workspace: ws }));
        }),
      );
      return results.flat();
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const wsId = editing?.workspaceId ?? selectedWsId;
      if (!wsId) throw new Error('Workspace inválido');

      const payload = {
        name: name.trim(),
        role,
        document: document.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        pixKey: pixKey.trim() || undefined,
      };

      if (editing) {
        return contactsApi.update(wsId, editing.id, {
          name: name.trim(),
          role,
          document: document.trim(),
          email: email.trim(),
          phone: phone.trim(),
          pixKey: pixKey.trim(),
        });
      }
      return contactsApi.create(wsId, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      queryClient.invalidateQueries({ queryKey: ['overview-registry-summary'] });
      setModalOpen(false);
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiError ? err.message : 'Erro ao salvar contato',
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (contact: ContactWithWorkspace) =>
      contactsApi.remove(contact.workspaceId, contact.id),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      queryClient.invalidateQueries({ queryKey: ['overview-registry-summary'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError ? err.message : 'Erro ao excluir contato',
      );
    },
  });

  const openCreateModal = () => {
    setEditing(null);
    setSelectedWsId(activeWorkspace?.id ?? targetWorkspaces[0]?.id ?? '');
    setName('');
    setRole('CLIENT');
    setDocument('');
    setEmail('');
    setPhone('');
    setPixKey('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (contact: ContactWithWorkspace) => {
    setEditing(contact);
    setSelectedWsId(contact.workspaceId);
    setName(contact.name);
    setRole(contact.role);
    setDocument(contact.document ?? '');
    setEmail(contact.email ?? '');
    setPhone(contact.phone ?? '');
    setPixKey(contact.pixKey ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const copyPix = async (contact: ContactWithWorkspace) => {
    if (!contact.pixKey) return;
    await navigator.clipboard.writeText(contact.pixKey);
    setCopiedId(contact.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const contacts = contactsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Contatos
          </h1>
          <p className="text-sm text-muted-foreground">
            Clientes, fornecedores e freelancers vinculados a contratos, projetos e lançamentos.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          Novo Contato
        </Button>
      </div>

      {actionError && (
        <div className="rounded-lg border border-expense/30 bg-expense/10 px-4 py-3 text-sm text-expense">
          {actionError}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'CLIENT', 'SUPPLIER', 'FREELANCER'] as const).map((r) => (
            <Button
              key={r}
              variant={roleFilter === r ? 'default' : 'outline'}
              size="sm"
              onClick={() => setRoleFilter(r)}
            >
              {r === 'ALL' ? 'Todos' : ROLE_LABELS[r]}
            </Button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar nome, CPF/CNPJ, PIX..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {contactsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando contatos...</p>
      ) : contacts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <Users className="h-8 w-8 text-muted-foreground" />
            <p className="font-medium">Nenhum contato encontrado</p>
            <p className="text-xs text-muted-foreground">
              Cadastre clientes, fornecedores ou freelancers para usar no fluxo de caixa e projetos.
            </p>
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Adicionar contato
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {contacts.map((contact) => (
            <Card key={contact.id}>
              <CardContent className="flex flex-col justify-between gap-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h3 className="truncate font-semibold">{contact.name}</h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={ROLE_BADGE_VARIANTS[contact.role]}>
                        {ROLE_LABELS[contact.role]}
                      </Badge>
                      {isConsolidated && (
                        <Badge
                          variant={
                            contact.workspace.type === 'BUSINESS'
                              ? 'income'
                              : 'forecast'
                          }
                        >
                          {contact.workspace.type === 'BUSINESS' ? 'PJ' : 'PF'}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => openEditModal(contact)}
                      aria-label="Editar contato"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 hover:text-expense"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Deseja excluir o contato "${contact.name}"?`,
                          )
                        ) {
                          deleteMutation.mutate(contact);
                        }
                      }}
                      aria-label="Excluir contato"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-muted-foreground">
                  {contact.document && (
                    <p className="tabular-nums">Doc: {contact.document}</p>
                  )}
                  {contact.email && (
                    <p className="flex items-center gap-1.5 truncate">
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{contact.email}</span>
                    </p>
                  )}
                  {contact.phone && (
                    <p className="flex items-center gap-1.5 tabular-nums">
                      <Phone className="h-3.5 w-3.5 shrink-0" />
                      <span>{contact.phone}</span>
                    </p>
                  )}
                </div>

                {contact.pixKey && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-xs">
                    <span className="truncate text-muted-foreground">
                      PIX: <span className="text-foreground">{contact.pixKey}</span>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => void copyPix(contact)}
                    >
                      {copiedId === contact.id ? (
                        <>
                          <Check className="h-3 w-3 text-income" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copiar
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Contato' : 'Novo Contato'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFormError(null);
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          {isConsolidated && !editing && (
            <div className="space-y-1.5">
              <Label htmlFor="ct-ws">Workspace</Label>
              <Select
                id="ct-ws"
                value={selectedWsId}
                onChange={(e) => setSelectedWsId(e.target.value)}
              >
                {targetWorkspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name} ({ws.type === 'BUSINESS' ? 'PJ' : 'PF'})
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ct-name">Nome / Razão Social</Label>
              <Input
                id="ct-name"
                required
                minLength={2}
                placeholder="Ex.: Studio Horizonte Ltda"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ct-role">Papel</Label>
              <Select
                id="ct-role"
                value={role}
                onChange={(e) => setRole(e.target.value as ContactRole)}
              >
                <option value="CLIENT">Cliente</option>
                <option value="SUPPLIER">Fornecedor</option>
                <option value="FREELANCER">Freelancer</option>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ct-doc">CPF ou CNPJ</Label>
              <Input
                id="ct-doc"
                placeholder="00.000.000/0001-00"
                value={document}
                onChange={(e) => setDocument(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ct-phone">Telefone / WhatsApp</Label>
              <Input
                id="ct-phone"
                placeholder="(11) 99999-9999"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ct-email">E-mail</Label>
              <Input
                id="ct-email"
                type="email"
                placeholder="financeiro@cliente.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ct-pix">Chave PIX</Label>
              <Input
                id="ct-pix"
                placeholder="E-mail, CNPJ, telefone ou aleatória"
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
              />
            </div>
          </div>

          {formError && <p className="text-xs text-expense">{formError}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
