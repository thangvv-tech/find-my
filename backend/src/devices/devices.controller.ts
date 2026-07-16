import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Res,
  Header,
  Query,
  Patch,
  Delete,
} from '@nestjs/common';
import { DevicesService } from './devices.service';
import { CreateDeviceDto } from './dto/create-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';
import type { FastifyReply } from 'fastify';

@Controller('devices')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Post()
  async create(@Body() body: CreateDeviceDto) {
    return this.devicesService.create(body);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: UpdateDeviceDto) {
    return this.devicesService.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.devicesService.remove(id);
  }

  @Get()
  async list(
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: number,
    @Query('q') q?: string,
    @Query('icon') icon?: string,
    @Query('battery') battery?: string,
  ) {
    const take = limit ? Number(limit) : 20;
    return this.devicesService.list(cursor, take, q, icon, battery);
  }

  @Get(':id/keyfile')
  @Header('Content-Type', 'application/octet-stream')
  async downloadKeyfile(@Param('id') id: string, @Res() res: FastifyReply) {
    const { buffer, filename } = await this.devicesService.getKeyfile(id);

    res.header('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }
}
