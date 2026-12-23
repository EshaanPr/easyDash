import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import Settings from "../../components/Settings/Settings";
import { ThemeProvider } from "../../context/ThemeContext";
import database from "../../services/database";
import matrixService from "../../services/matrix";

vi.mock("../../services/database");
vi.mock("../../services/matrix");

const renderSettings = (status) => {
  matrixService.getCredentialStatus.mockResolvedValue(status);
  render(
    <ThemeProvider>
      <Settings />
    </ThemeProvider>,
  );
};

describe("Settings login storage wording", () => {
  beforeEach(() => {
    database.get.mockResolvedValue(null);
  });

  it("says the token is encrypted when it is", async () => {
    renderSettings({ encryptionAvailable: true, savedLoginUnreadable: false });
    expect(await screen.findByText(/token is saved.*encrypted/)).toBeInTheDocument();
  });

  it("says the login is not saved when there is no keyring", async () => {
    renderSettings({ encryptionAvailable: false, savedLoginUnreadable: false });
    expect(await screen.findByText(/login is not saved to disk/)).toBeInTheDocument();
  });

  it("warns when the saved login cannot be decrypted", async () => {
    renderSettings({ encryptionAvailable: true, savedLoginUnreadable: true });
    expect(await screen.findByText(/could not be decrypted/)).toBeInTheDocument();
  });
});
