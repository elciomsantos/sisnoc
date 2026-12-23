import { Global, Module } from "@nestjs/common";
import { JwtVerifierService } from "./jwt-verifier.service";

/** Global: guards em qualquer modulo usam a verificacao JWT. */
@Global()
@Module({
  providers: [JwtVerifierService],
  exports: [JwtVerifierService],
})
export class SecurityModule {}
