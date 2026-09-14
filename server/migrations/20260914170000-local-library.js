'use strict'

/**
 * 本地库（直读式）改造：
 *  - file 表增加归档定位字段：页不再落盘为图片文件，而是记录"哪个压缩包里的哪个条目"
 *  - 新增 sourceRoot（扫描根目录）
 *  - 新增 archiveState（每个归档的扫描状态，用于增量扫描与"文件消失就隐藏"）
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up (queryInterface, Sequelize) {
    // 1. file 表：直读式定位信息
    await queryInterface.addColumn('file', 'archivePath', {
      type: Sequelize.DataTypes.STRING,
      allowNull: true
    })
    await queryInterface.addColumn('file', 'entryName', {
      type: Sequelize.DataTypes.STRING,
      allowNull: true
    })
    await queryInterface.addColumn('file', 'mimeType', {
      type: Sequelize.DataTypes.STRING,
      allowNull: true
    })
    // 归档从磁盘消失时置位，页记录保留、仅隐藏
    await queryInterface.addColumn('file', 'isMissing', {
      type: Sequelize.DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    })

    // 2. 扫描根目录
    await queryInterface.createTable('sourceRoot', {
      id: {
        allowNull: false,
        type: Sequelize.DataTypes.UUID,
        primaryKey: true
      },
      path: {
        allowNull: false,
        type: Sequelize.DataTypes.STRING,
        unique: true
      },
      enabled: {
        allowNull: false,
        type: Sequelize.DataTypes.BOOLEAN,
        defaultValue: true
      },
      autoScan: {
        allowNull: false,
        type: Sequelize.DataTypes.BOOLEAN,
        defaultValue: true
      },
      lastScanAt: {
        allowNull: true,
        type: Sequelize.DataTypes.DATE
      },
      lastScanResult: {
        allowNull: true,
        type: Sequelize.DataTypes.TEXT
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DataTypes.DATE
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DataTypes.DATE
      }
    })

    // 3. 归档扫描状态
    await queryInterface.createTable('archiveState', {
      id: {
        allowNull: false,
        type: Sequelize.DataTypes.UUID,
        primaryKey: true
      },
      path: {
        allowNull: false,
        type: Sequelize.DataTypes.STRING,
        unique: true
      },
      rootPath: {
        allowNull: true,
        type: Sequelize.DataTypes.STRING
      },
      size: {
        allowNull: true,
        type: Sequelize.DataTypes.BIGINT
      },
      mtimeMs: {
        allowNull: true,
        type: Sequelize.DataTypes.BIGINT
      },
      pageCount: {
        allowNull: true,
        type: Sequelize.DataTypes.INTEGER
      },
      status: {
        allowNull: false,
        type: Sequelize.DataTypes.STRING,
        defaultValue: 'ready'
      },
      note: {
        allowNull: true,
        type: Sequelize.DataTypes.TEXT
      },
      mangaId: {
        allowNull: true,
        type: Sequelize.DataTypes.UUID
      },
      scannedAt: {
        allowNull: true,
        type: Sequelize.DataTypes.DATE
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DataTypes.DATE
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DataTypes.DATE
      }
    })
  },

  async down (queryInterface) {
    await queryInterface.dropTable('archiveState')
    await queryInterface.dropTable('sourceRoot')
    await queryInterface.removeColumn('file', 'isMissing')
    await queryInterface.removeColumn('file', 'mimeType')
    await queryInterface.removeColumn('file', 'entryName')
    await queryInterface.removeColumn('file', 'archivePath')
  }
}
