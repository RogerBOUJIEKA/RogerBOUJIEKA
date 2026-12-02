import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { purchasePackSchema, redeemGiftSchema } from '@kle/shared';
import type { z } from 'zod';
import { CurrentUser, Public, type AuthUser } from '../auth/auth.decorators.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { PacksService } from './packs.service.js';

@Controller('packs')
export class PacksController {
  constructor(private readonly packs: PacksService) {}

  @Public()
  @Get()
  catalog(@Query('country') country?: string) {
    return this.packs.catalog(country?.toUpperCase() ?? 'CM');
  }

  @Get('me')
  async mine(@CurrentUser() user: AuthUser) {
    return { active: await this.packs.getActivePack(user.id), history: await this.packs.history(user.id) };
  }

  @Post('purchase')
  purchase(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(purchasePackSchema)) body: z.output<typeof purchasePackSchema>,
  ) {
    return this.packs.purchase(user, body);
  }

  /** Offrir un pack à un proche : il l'active avec un code sur son propre compte. */
  @Post('gifts')
  offer(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(purchasePackSchema)) body: z.output<typeof purchasePackSchema>,
  ) {
    return this.packs.offer(user, body);
  }

  @Get('gifts')
  gifts(@CurrentUser() user: AuthUser) {
    return this.packs.gifts(user.id);
  }

  @Post('gifts/redeem')
  redeem(@CurrentUser() user: AuthUser, @Body(new ZodPipe(redeemGiftSchema)) body: z.output<typeof redeemGiftSchema>) {
    return this.packs.redeem(user, body.code);
  }
}
