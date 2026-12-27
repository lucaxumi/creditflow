import {
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Roles, type IdentityRequest } from '../identity/access.guard';
import { actorOf } from '../shared/authorized-transaction';
import { NotificationPageDto, NotificationQueryDto } from './notification.dto';
import { ALL_ROLES, NotificationService } from './notification.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Roles(...ALL_ROLES)
@Controller('notifications')
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: NotificationPageDto })
  list(@Req() req: IdentityRequest, @Query() query: NotificationQueryDto) {
    return this.notifications.list(actorOf(req), query);
  }

  @Put(':id/read')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @ApiNoContentResponse()
  markRead(@Req() req: IdentityRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(actorOf(req), id);
  }
}
