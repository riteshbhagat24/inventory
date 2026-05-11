import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateUnitDto, UpdateUnitDto } from './dto/unit.dto';

@Injectable()
export class UnitsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.unit.findMany({ orderBy: { code: 'asc' } });
  }

  async create(dto: CreateUnitDto) {
    const exists = await this.prisma.unit.findUnique({ where: { code: dto.code.toUpperCase() } });
    if (exists) throw new ConflictException('Unit code already exists');
    return this.prisma.unit.create({ data: { name: dto.name, code: dto.code.toUpperCase() } });
  }

  async update(id: string, dto: UpdateUnitDto) {
    const unit = await this.prisma.unit.findUnique({ where: { id } });
    if (!unit) throw new NotFoundException('Unit not found');
    return this.prisma.unit.update({
      where: { id },
      data: { ...dto, code: dto.code ? dto.code.toUpperCase() : undefined },
    });
  }

  async remove(id: string) {
    const unit = await this.prisma.unit.findUnique({ where: { id } });
    if (!unit) throw new NotFoundException('Unit not found');
    return this.prisma.unit.update({ where: { id }, data: { isActive: false } });
  }
}
