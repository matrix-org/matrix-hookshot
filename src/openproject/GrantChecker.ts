import { Appservice, Intent } from "matrix-bot-sdk";
import { OpenProjectConnection } from "../Connections/OpenProjectConnection";
import { GrantChecker } from "../grants/GrantCheck";
import { UserTokenStore } from "../tokens/UserTokenStore";

interface OpenProjectGrantConnectionId {
  url: string;
}

export class OpenProjectGrantChecker extends GrantChecker<OpenProjectGrantConnectionId> {
  constructor(
    private readonly as: Appservice,
    intent: Intent,
    private readonly tokenStore: UserTokenStore,
    private readonly baseUrl: URL,
  ) {
    super(intent, "openproject");
  }

  protected async checkFallback(
    roomId: string,
    connectionId: OpenProjectGrantConnectionId,
    sender?: string,
  ) {
    if (!sender) {
      // Cannot validate without a sender.
      return false;
    }
    if (this.as.isNamespacedUser(sender)) {
      // Bridge is always valid.
      return true;
    }
    try {
      await OpenProjectConnection.assertUserHasAccessToProject(
        this.tokenStore,
        sender,
        connectionId.url,
        this.baseUrl,
      );
      return true;
    } catch {
      return false;
    }
  }
}
