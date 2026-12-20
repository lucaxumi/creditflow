import { Controller, Get, Header } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { LivenessDto, ReadinessDto, ReadinessUnavailableDto } from './health.dto';
import { Public } from '../identity/access.guard';
import { HealthService } from './health.service';

@Public()
@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: LivenessDto, description: 'Process is responding' })
  live(): LivenessDto {
    return this.health.live();
  }

  @Get('storage')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'Private object bucket reachable with configured identity' })
  @ApiServiceUnavailableResponse({ description: 'Storage unavailable' })
  storageReady() {
    return this.health.storageReady();
  }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ReadinessDto })
  @ApiServiceUnavailableResponse({ type: ReadinessUnavailableDto })
  ready(): Promise<ReadinessDto> {
    return this.health.ready();
  }
}
