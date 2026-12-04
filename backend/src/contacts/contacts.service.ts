import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { ContactRole, CreateContactDto } from './dto/create-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';

@Injectable()
export class ContactsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspacesService: WorkspacesService,
  ) {}

  async findAll(
    userId: string,
    workspaceId: string,
    filters?: { role?: ContactRole; search?: string },
  ) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const search = filters?.search?.trim();

    return this.prisma.contact.findMany({
      where: {
        workspaceId,
        ...(filters?.role ? { role: filters.role } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search } },
                { document: { contains: search } },
                { email: { contains: search } },
                { pixKey: { contains: search } },
              ],
            }
          : {}),
      },
      orderBy: [{ name: 'asc' }],
    });
  }

  async create(userId: string, workspaceId: string, dto: CreateContactDto) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    return this.prisma.contact.create({
      data: {
        workspaceId,
        name: dto.name.trim(),
        document: dto.document?.trim() ?? null,
        email: dto.email?.trim().toLowerCase() ?? null,
        phone: dto.phone?.trim() ?? null,
        pixKey: dto.pixKey?.trim() ?? null,
        role: dto.role ?? 'CLIENT',
      },
    });
  }

  async update(
    userId: string,
    workspaceId: string,
    contactId: string,
    dto: UpdateContactDto,
  ) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const existing = await this.prisma.contact.findFirst({
      where: { id: contactId, workspaceId },
    });

    if (!existing) {
      throw new NotFoundException('Contato não encontrado neste workspace');
    }

    return this.prisma.contact.update({
      where: { id: contactId },
      data: {
        name: dto.name !== undefined ? dto.name.trim() : undefined,
        document:
          dto.document !== undefined ? dto.document?.trim() ?? null : undefined,
        email:
          dto.email !== undefined
            ? dto.email?.trim().toLowerCase() ?? null
            : undefined,
        phone: dto.phone !== undefined ? dto.phone?.trim() ?? null : undefined,
        pixKey:
          dto.pixKey !== undefined ? dto.pixKey?.trim() ?? null : undefined,
        role: dto.role,
      },
    });
  }

  async remove(userId: string, workspaceId: string, contactId: string) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const existing = await this.prisma.contact.findFirst({
      where: { id: contactId, workspaceId },
    });

    if (!existing) {
      throw new NotFoundException('Contato não encontrado neste workspace');
    }

    const [contracts, projects, transactions] = await Promise.all([
      this.prisma.recurringContract.count({ where: { contactId } }),
      this.prisma.project.count({ where: { contactId } }),
      this.prisma.transaction.count({ where: { contactId } }),
    ]);

    if (contracts + projects + transactions > 0) {
      throw new ConflictException(
        'Este contato possui contratos, projetos ou lançamentos vinculados.',
      );
    }

    await this.prisma.contact.delete({ where: { id: contactId } });
    return { deleted: true, id: contactId };
  }
}
