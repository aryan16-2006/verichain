const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("CertiChainAccessControl", function () {
  let AccessControl;
  let accessControl;
  let admin, registrar, user;

  beforeEach(async function () {
    [admin, registrar, user] = await ethers.getSigners();
    AccessControl = await ethers.getContractFactory("CertiChainAccessControl");
    accessControl = await AccessControl.deploy(admin.address);
  });

  it("should grant default admin role to deployer/admin", async function () {
    const DEFAULT_ADMIN_ROLE = await accessControl.DEFAULT_ADMIN_ROLE();
    expect(await accessControl.hasRole(DEFAULT_ADMIN_ROLE, admin.address)).to.be.true;
    expect(await accessControl.hasRole(DEFAULT_ADMIN_ROLE, user.address)).to.be.false;
  });

  it("should allow admin to grant and revoke registrar role", async function () {
    const REGISTRAR_ROLE = await accessControl.REGISTRAR_ROLE();
    
    // Grant role
    await accessControl.connect(admin).grantRole(REGISTRAR_ROLE, registrar.address);
    expect(await accessControl.hasRole(REGISTRAR_ROLE, registrar.address)).to.be.true;

    // Revoke role
    await accessControl.connect(admin).revokeRole(REGISTRAR_ROLE, registrar.address);
    expect(await accessControl.hasRole(REGISTRAR_ROLE, registrar.address)).to.be.false;
  });

  it("should fail to grant role if not admin", async function () {
    const REGISTRAR_ROLE = await accessControl.REGISTRAR_ROLE();
    await expect(
      accessControl.connect(user).grantRole(REGISTRAR_ROLE, user.address)
    ).to.be.reverted; // Reverted by OpenZeppelin's standard AccessControl check
  });
});
