package com.omar.beautycenter.setup.dto;

public record SetupStatusResponse(boolean initialOwnerSetupRequired, boolean offlinePassword) {
}
